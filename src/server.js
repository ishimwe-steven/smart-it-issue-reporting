
const { createApp } = require('./app');
const { initializeDatabase } = require('./database');
const { version } = require('../package.json');

const PORT = process.env.PORT || 3000;

const db = initializeDatabase();
const app = createApp(db);

const server = app.listen(PORT, '0.0.0.0', () => {
    console.log('==========================================');
    console.log('Smart IT Equipment Issue Reporting System');
    console.log(`Application version: ${version}`);
    console.log(`Server: http://localhost:${PORT}`);
    console.log(`Health: http://localhost:${PORT}/health`);
    console.log(`Metrics: http://localhost:${PORT}/metrics`);
    console.log('Database connected successfully');
    console.log('==========================================');
});

// Graceful shutdown for container deployments
function shutdown() {
    console.log('Shutting down application...');

    server.close(() => {
        db.close();
        console.log('Database connection closed');
        process.exit(0);
    });

    setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
