
const request = require('supertest');
const { createApp } = require('../src/app');
const { initializeDatabase } = require('../src/database');
const { version } = require('../package.json');

let app;
let db;

// Sample equipment issue
const sampleIssue = {
    reporter_name: 'Test Student',
    equipment: 'Dell Desktop Computer',
    category: 'Computer',
    location: 'Computer Lab 01',
    description: 'Computer fails to start',
    priority: 'High'
};

// Create an isolated database before every test
beforeEach(() => {
    db = initializeDatabase(':memory:');
    app = createApp(db);
});

// Close the database after every test
afterEach(() => {
    db.close();
});

// Helper function for creating test issues
async function createIssue(data = sampleIssue) {
    const response = await request(app)
        .post('/api/issues')
        .send(data);

    expect(response.statusCode).toBe(201);

    return response.body.issue;
}

describe('Smart IT Equipment Issue Reporting System', () => {

    // TC01
    test('TC01 - Application homepage loads successfully', async () => {
        const response = await request(app).get('/');

        expect(response.statusCode).toBe(200);
        expect(response.text).toContain('Smart IT Support');
    });

    // TC02
    test('TC02 - Application health check is successful', async () => {
        const response = await request(app).get('/health');

        expect(response.statusCode).toBe(200);
        expect(response.body.status).toBe('healthy');
        expect(response.body.database).toBe('connected');
    });

    // TC03
    test('TC03 - Application version is returned correctly', async () => {
        const response = await request(app)
            .get('/api/version');

        expect(response.statusCode).toBe(200);
        expect(response.body.version).toBe(version);
    });

    // TC04
    test('TC04 - Empty database returns an empty issue list', async () => {
        const response = await request(app)
            .get('/api/issues');

        expect(response.statusCode).toBe(200);
        expect(response.body).toEqual([]);
    });

    // TC05
    test('TC05 - A valid equipment issue is created', async () => {
        const issue = await createIssue();

        expect(issue.id).toBeDefined();
        expect(issue.equipment).toBe(sampleIssue.equipment);
        expect(issue.status).toBe('Pending');
        expect(issue.priority).toBe('High');
    });

    // TC06
    test('TC06 - Missing required fields are rejected', async () => {
        const response = await request(app)
            .post('/api/issues')
            .send({
                equipment: 'Printer'
            });

        expect(response.statusCode).toBe(400);
        expect(response.body.error).toBeDefined();

        const stats = await request(app).get('/api/stats');
        expect(stats.body.total).toBe(0);
    });

    // TC07
    test('TC07 - Invalid priority is rejected', async () => {
        const response = await request(app)
            .post('/api/issues')
            .send({
                ...sampleIssue,
                priority: 'Unknown'
            });

        expect(response.statusCode).toBe(400);
        expect(response.body.error).toBe('Invalid priority level');
    });

    // TC08
    test('TC08 - An existing equipment issue is retrieved', async () => {
        const issue = await createIssue();

        const response = await request(app)
            .get(`/api/issues/${issue.id}`);

        expect(response.statusCode).toBe(200);
        expect(response.body.id).toBe(issue.id);
        expect(response.body.equipment).toBe(sampleIssue.equipment);
    });

    // TC09
    test('TC09 - A nonexistent issue returns HTTP 404', async () => {
        const response = await request(app)
            .get('/api/issues/9999');

        expect(response.statusCode).toBe(404);
        expect(response.body.error).toBe('Issue not found');
    });

    // TC10
    test('TC10 - Equipment issue status is updated', async () => {
        const issue = await createIssue();

        const response = await request(app)
            .patch(`/api/issues/${issue.id}/status`)
            .send({
                status: 'Resolved'
            });

        expect(response.statusCode).toBe(200);
        expect(response.body.issue.status).toBe('Resolved');

        const stored = await request(app)
            .get(`/api/issues/${issue.id}`);

        expect(stored.body.status).toBe('Resolved');
    });

    // TC11
    test('TC11 - Invalid issue status is rejected', async () => {
        const issue = await createIssue();

        const response = await request(app)
            .patch(`/api/issues/${issue.id}/status`)
            .send({
                status: 'Unknown'
            });

        expect(response.statusCode).toBe(400);
        expect(response.body.error).toBe('Invalid issue status');
    });

    // TC12
    test('TC12 - Dashboard statistics are calculated correctly', async () => {
        await createIssue();

        const secondIssue = await createIssue({
            ...sampleIssue,
            equipment: 'HP Printer'
        });

        const thirdIssue = await createIssue({
            ...sampleIssue,
            equipment: 'Wi-Fi Router'
        });

        await request(app)
            .patch(`/api/issues/${secondIssue.id}/status`)
            .send({
                status: 'In Progress'
            })
            .expect(200);

        await request(app)
            .patch(`/api/issues/${thirdIssue.id}/status`)
            .send({
                status: 'Resolved'
            })
            .expect(200);

        const response = await request(app)
            .get('/api/stats');

        expect(response.statusCode).toBe(200);

        expect(response.body).toEqual({
            total: 3,
            pending: 1,
            in_progress: 1,
            resolved: 1
        });
    });

    // TC13
    test('TC13 - Equipment issue is deleted successfully', async () => {
        const issue = await createIssue();

        const response = await request(app)
            .delete(`/api/issues/${issue.id}`);

        expect(response.statusCode).toBe(200);

        const verification = await request(app)
            .get(`/api/issues/${issue.id}`);

        expect(verification.statusCode).toBe(404);
    });

    // TC14
    test('TC14 - Prometheus monitoring metrics are exposed', async () => {
        await createIssue();

        await request(app).get('/health');

        const response = await request(app)
            .get('/metrics');

        expect(response.statusCode).toBe(200);

        expect(response.text).toContain(
            'http_requests_total'
        );

        expect(response.text).toContain(
            'it_equipment_issues_total 1'
        );

        expect(response.text).toContain(
            'it_equipment_issues_by_status{status="Pending"} 1'
        );
    });

    // TC15
    test('TC15 - Unknown endpoint returns HTTP 404', async () => {
        const response = await request(app)
            .get('/api/unknown-endpoint');

        expect(response.statusCode).toBe(404);
        expect(response.body.error).toBe('Endpoint not found');
    });

});
