# Smart IT Equipment Issue Reporting System

## Project Overview

A web-based application for reporting, tracking and managing IT equipment issues within an institution.

This project demonstrates the implementation of an automated DevOps CI/CD pipeline as part of an individual Bachelor of Technology DevOps assignment at Rwanda Polytechnic – Musanze College.

## Application Features

- IT equipment issue reporting
- Equipment categorization
- Priority management
- Issue status tracking
- Dashboard statistics
- Search and filtering
- Issue deletion
- Application health checks
- Prometheus monitoring metrics
- Application version tracking

## Technologies

- HTML, CSS and JavaScript
- Node.js
- Express.js
- SQLite
- Prometheus client library

## Local Installation

Requires Node.js 24 or a compatible version supporting the built-in SQLite module.

Install dependencies:

```bash
npm ci
```

Start the application:

```bash
npm start
```

Open the application:

http://localhost:3000

## Application Endpoints

| Endpoint | Description |
|---|---|
| `/` | Application dashboard |
| `/health` | Application health check |
| `/metrics` | Prometheus metrics |
| `/api/version` | Application version |
| `/api/issues` | Equipment issue records |
| `/api/stats` | Dashboard statistics |

## Planned DevOps Pipeline

Jira → Git → GitHub → Jenkins → Automated Testing → Docker → Docker Hub → Kubernetes → Prometheus → Grafana

## Security Notice

This application is intended for a controlled educational demonstration environment and does not currently implement authentication or role-based access control.

## Developer

Ishimwe Steven

Bachelor of Technology Student

Rwanda Polytechnic – Musanze College

## Project Version

1.0.0
