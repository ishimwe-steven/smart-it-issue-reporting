
const express = require('express');
const path = require('node:path');
const promClient = require('prom-client');
const { initializeDatabase } = require('./database');
const { version } = require('../package.json');

function createApp(db = initializeDatabase()) {
    const app = express();

    app.disable('x-powered-by');
    app.use(express.json({ limit: '100kb' }));

    // Prometheus monitoring configuration
    const register = new promClient.Registry();

    promClient.collectDefaultMetrics({ register });

    const httpRequests = new promClient.Counter({
        name: 'http_requests_total',
        help: 'Total number of HTTP requests',
        labelNames: ['method', 'route', 'status_code'],
        registers: [register]
    });

    const httpDuration = new promClient.Histogram({
        name: 'http_request_duration_seconds',
        help: 'HTTP request duration in seconds',
        labelNames: ['method', 'route', 'status_code'],
        buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
        registers: [register]
    });

    const totalIssues = new promClient.Gauge({
        name: 'it_equipment_issues_total',
        help: 'Current number of reported equipment issues',
        registers: [register],
        collect() {
            const result = db.prepare(
                'SELECT COUNT(*) AS total FROM issues'
            ).get();

            this.set(result.total);
        }
    });

    const issuesByStatus = new promClient.Gauge({
        name: 'it_equipment_issues_by_status',
        help: 'Number of issues grouped by status',
        labelNames: ['status'],
        registers: [register],
        collect() {
            const statuses = [
                'Pending', 'In Progress', 'Resolved'
            ];

            for (const status of statuses) {
                const result = db.prepare(
                    'SELECT COUNT(*) AS total FROM issues WHERE status = ?'
                ).get(status);

                this.set({ status }, result.total);
            }
        }
    });

    // HTTP request monitoring middleware
    app.use((req, res, next) => {
        const start = process.hrtime.bigint();

        res.on('finish', () => {
            const duration =
                Number(process.hrtime.bigint() - start) / 1e9;

            const labels = {
                method: req.method,
                route: req.route?.path || 'other',
                status_code: String(res.statusCode)
            };

            httpRequests.inc(labels);
            httpDuration.observe(labels, duration);
        });

        next();
    });

    // Serve frontend files
    app.use(express.static(
        path.join(__dirname, '../public')
    ));

    // Allowed application values
    const priorities = [
        'Low', 'Medium', 'High', 'Critical'
    ];

    const statuses = [
        'Pending', 'In Progress', 'Resolved'
    ];

    // 1. Application health check
    app.get('/health', (req, res) => {
        try {
            db.prepare('SELECT 1').get();

            res.json({
                status: 'healthy',
                database: 'connected',
                version,
                uptime: process.uptime(),
                timestamp: new Date().toISOString()
            });
        } catch (error) {
            res.status(503).json({
                status: 'unhealthy',
                database: 'unavailable'
            });
        }
    });

    // 2. Application version
    app.get('/api/version', (req, res) => {
        res.json({
            application: 'Smart IT Equipment Issue Reporting System',
            version
        });
    });

    // 3. Prometheus metrics endpoint
    app.get('/metrics', async (req, res) => {
        res.set('Content-Type', register.contentType);
        res.send(await register.metrics());
    });

    // 4. Retrieve all issues
    app.get('/api/issues', (req, res) => {
        const issues = db.prepare(`
            SELECT * FROM issues
            ORDER BY id DESC
        `).all();

        res.json(issues);
    });

    // 5. Retrieve a single issue
    app.get('/api/issues/:id', (req, res) => {
        const issue = db.prepare(`
            SELECT * FROM issues WHERE id = ?
        `).get(req.params.id);

        if (!issue) {
            return res.status(404).json({
                error: 'Issue not found'
            });
        }

        res.json(issue);
    });

    // 6. Report a new equipment issue
    app.post('/api/issues', (req, res) => {
        const {
            reporter_name,
            equipment,
            category,
            location,
            description,
            priority = 'Medium'
        } = req.body || {};

        const requiredFields = [
            reporter_name,
            equipment,
            category,
            location,
            description
        ];

        if (requiredFields.some(value =>
            typeof value !== 'string' ||
            !value.trim() ||
            value.length > 2000
        )) {
            return res.status(400).json({
                error: 'All required fields must contain valid text'
            });
        }

        if (!priorities.includes(priority)) {
            return res.status(400).json({
                error: 'Invalid priority level'
            });
        }

        const result = db.prepare(`
            INSERT INTO issues (
                reporter_name,
                equipment,
                category,
                location,
                description,
                priority
            )
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(
            reporter_name.trim(),
            equipment.trim(),
            category.trim(),
            location.trim(),
            description.trim(),
            priority
        );

        const issue = db.prepare(`
            SELECT * FROM issues WHERE id = ?
        `).get(result.lastInsertRowid);

        res.status(201).json({
            message: 'Issue reported successfully',
            issue
        });
    });

    // 7. Update issue status
    app.patch('/api/issues/:id/status', (req, res) => {
        const { status } = req.body || {};

        if (!statuses.includes(status)) {
            return res.status(400).json({
                error: 'Invalid issue status'
            });
        }

        const result = db.prepare(`
            UPDATE issues
            SET status = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(status, req.params.id);

        if (result.changes === 0) {
            return res.status(404).json({
                error: 'Issue not found'
            });
        }

        const issue = db.prepare(`
            SELECT * FROM issues WHERE id = ?
        `).get(req.params.id);

        res.json({
            message: 'Issue status updated successfully',
            issue
        });
    });

    // 8. Delete an issue
    app.delete('/api/issues/:id', (req, res) => {
        const result = db.prepare(`
            DELETE FROM issues WHERE id = ?
        `).run(req.params.id);

        if (result.changes === 0) {
            return res.status(404).json({
                error: 'Issue not found'
            });
        }

        res.json({
            message: 'Issue deleted successfully'
        });
    });

    // 9. Dashboard statistics
    app.get('/api/stats', (req, res) => {
        const stats = db.prepare(`
            SELECT
                COUNT(*) AS total,
                COUNT(CASE WHEN status = 'Pending'
                    THEN 1 END) AS pending,
                COUNT(CASE WHEN status = 'In Progress'
                    THEN 1 END) AS in_progress,
                COUNT(CASE WHEN status = 'Resolved'
                    THEN 1 END) AS resolved
            FROM issues
        `).get();

        res.json(stats);
    });

    // Handle unknown endpoints
    app.use((req, res) => {
        res.status(404).json({
            error: 'Endpoint not found'
        });
    });

    // Global error handler
    app.use((error, req, res, next) => {
        console.error(error.message);

        const status = error.status === 400 ? 400 :
            error.status === 413 ? 413 : 500;

        res.status(status).json({
            error: status === 400 ? 'Invalid request body' :
                status === 413 ? 'Request body too large' :
                'Internal server error'
        });
    });

    return app;
}

module.exports = { createApp };
