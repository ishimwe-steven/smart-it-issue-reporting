
'use strict';

const $ = id => document.getElementById(id);

let issues = [];
let notificationTimer;

const issueDialog = $('issue-dialog');
const issueForm = $('issue-form');
const detailsDialog = $('details-dialog');

const statuses = ['Pending', 'In Progress', 'Resolved'];

// Communicate with the backend REST API
async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        cache: 'no-store',
        headers: {
            'Content-Type': 'application/json',
            ...options.headers
        }
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || 'Request failed');
    }

    return data;
}

// Display notification messages
function notify(message, type = 'success') {
    const notification = $('notification');

    clearTimeout(notificationTimer);

    notification.textContent = message;
    notification.className = `notification ${type}`;
    notification.hidden = false;

    notificationTimer = setTimeout(() => {
        notification.hidden = true;
    }, 5000);
}

// Load dashboard statistics
async function loadStats() {
    const stats = await apiRequest('/api/stats');

    $('total').textContent = stats.total;
    $('pending').textContent = stats.pending;
    $('in-progress').textContent = stats.in_progress;
    $('resolved').textContent = stats.resolved;
}

// Load all equipment issues
async function loadIssues() {
    issues = await apiRequest('/api/issues');
    renderIssues();
}

// Safely create table cells
function createCell(value) {
    const td = document.createElement('td');
    td.textContent = value;
    return td;
}

// Display equipment issues
function renderIssues() {
    const search = $('search').value.trim().toLowerCase();
    const status = $('status-filter').value;
    const priority = $('priority-filter').value;

    const filtered = issues.filter(issue => {
        const searchable = [
            issue.id,
            issue.equipment,
            issue.reporter_name,
            issue.category,
            issue.location,
            issue.description
        ].join(' ').toLowerCase();

        return searchable.includes(search) &&
            (!status || issue.status === status) &&
            (!priority || issue.priority === priority);
    });

    const table = $('issues-table');
    table.replaceChildren();

    $('empty-state').hidden = filtered.length !== 0;

    $('record-count').textContent =
        `Showing ${filtered.length} of ${issues.length} issues`;

    for (const issue of filtered) {
        const row = document.createElement('tr');

        row.appendChild(createCell(`#${issue.id}`));

        const equipment = document.createElement('td');

        const name = document.createElement('strong');
        name.textContent = issue.equipment;

        const category = document.createElement('small');
        category.textContent = issue.category;

        equipment.append(name, category);
        row.appendChild(equipment);

        row.appendChild(createCell(issue.reporter_name));
        row.appendChild(createCell(issue.location));

        // Priority indicator
        const priorityCell = document.createElement('td');
        const priorityBadge = document.createElement('span');

        priorityBadge.className =
            `pill priority-${issue.priority.toLowerCase()}`;

        priorityBadge.textContent = issue.priority;

        priorityCell.appendChild(priorityBadge);
        row.appendChild(priorityCell);

        // Status selection
        const statusCell = document.createElement('td');
        const select = document.createElement('select');

        select.className = 'status-select';
        select.setAttribute(
            'aria-label',
            `Status of issue ${issue.id}`
        );

        for (const value of statuses) {
            const option = document.createElement('option');

            option.value = value;
            option.textContent = value;
            option.selected = issue.status === value;

            select.appendChild(option);
        }

        select.addEventListener('change', async () => {
            select.disabled = true;

            try {
                await apiRequest(
                    `/api/issues/${issue.id}/status`,
                    {
                        method: 'PATCH',
                        body: JSON.stringify({
                            status: select.value
                        })
                    }
                );

                notify('Issue status updated successfully');
                await refreshDashboard();

            } catch (error) {
                select.value = issue.status;
                notify(error.message, 'error');

            } finally {
                select.disabled = false;
            }
        });

        statusCell.appendChild(select);
        row.appendChild(statusCell);

        // View and delete actions
        const actionCell = document.createElement('td');
        const actions = document.createElement('div');

        actions.className = 'actions';

        const viewButton = document.createElement('button');
        viewButton.textContent = 'View';
        viewButton.className = 'action-btn';

        viewButton.addEventListener('click', () => {
            showDetails(issue);
        });

        const deleteButton = document.createElement('button');
        deleteButton.textContent = 'Delete';
        deleteButton.className = 'action-btn delete-btn';

        deleteButton.addEventListener('click', async () => {
            const confirmed = window.confirm(
                `Delete equipment issue #${issue.id}?`
            );

            if (!confirmed) return;

            deleteButton.disabled = true;

            try {
                await apiRequest(
                    `/api/issues/${issue.id}`,
                    { method: 'DELETE' }
                );

                notify('Issue deleted successfully');
                await refreshDashboard();

            } catch (error) {
                notify(error.message, 'error');

            } finally {
                deleteButton.disabled = false;
            }
        });

        actions.append(viewButton, deleteButton);
        actionCell.appendChild(actions);

        row.appendChild(actionCell);
        table.appendChild(row);
    }
}

// Display individual issue details
function showDetails(issue) {
    const details = $('issue-details');
    details.replaceChildren();

    const fields = [
        ['Issue ID', issue.id],
        ['Reporter', issue.reporter_name],
        ['Equipment', issue.equipment],
        ['Category', issue.category],
        ['Location', issue.location],
        ['Description', issue.description],
        ['Priority', issue.priority],
        ['Status', issue.status],
        ['Created at (UTC)', issue.created_at],
        ['Updated at (UTC)', issue.updated_at]
    ];

    for (const [label, value] of fields) {
        const paragraph = document.createElement('p');
        const heading = document.createElement('strong');

        heading.textContent = `${label}: `;

        paragraph.append(
            heading,
            document.createTextNode(String(value))
        );

        details.appendChild(paragraph);
    }

    detailsDialog.showModal();
}

// Check application health
async function checkHealth() {
    const indicator = $('health-status');

    try {
        const health = await apiRequest('/health');

        if (health.status !== 'healthy') {
            throw new Error('Unhealthy application');
        }

        indicator.textContent = '● System Online';
        indicator.className = 'health online';

    } catch {
        indicator.textContent = '● System Offline';
        indicator.className = 'health offline';
    }
}

// Display deployed application version
async function loadVersion() {
    try {
        const data = await apiRequest('/api/version');

        $('version').textContent = `Version ${data.version}`;

    } catch {
        $('version').textContent = 'Version unavailable';
    }
}

// Refresh dashboard data
async function refreshDashboard() {
    try {
        await Promise.all([
            loadIssues(),
            loadStats()
        ]);

    } catch (error) {
        notify(error.message, 'error');
    }
}

// Open the issue reporting form
$('open-form').addEventListener('click', () => {
    issueForm.reset();
    $('form-error').hidden = true;
    issueDialog.showModal();
});

$('close-form').addEventListener('click', () => {
    issueDialog.close();
});

$('cancel-form').addEventListener('click', () => {
    issueDialog.close();
});

$('close-details').addEventListener('click', () => {
    detailsDialog.close();
});

// Submit new equipment issues
issueForm.addEventListener('submit', async event => {
    event.preventDefault();

    const submitButton = $('submit-issue');
    const formError = $('form-error');

    submitButton.disabled = true;
    submitButton.textContent = 'Submitting...';
    formError.hidden = true;

    const formData = new FormData(issueForm);
    const issue = Object.fromEntries(formData.entries());

    try {
        await apiRequest('/api/issues', {
            method: 'POST',
            body: JSON.stringify(issue)
        });

        issueForm.reset();
        issueDialog.close();

        notify('Equipment issue reported successfully');

        await refreshDashboard();

    } catch (error) {
        formError.textContent = error.message;
        formError.hidden = false;

    } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'Submit Issue';
    }
});

// Search and filter events
$('search').addEventListener('input', renderIssues);
$('status-filter').addEventListener('change', renderIssues);
$('priority-filter').addEventListener('change', renderIssues);

$('refresh').addEventListener('click', async () => {
    await refreshDashboard();
    await checkHealth();
    await loadVersion();
});

// Initial dashboard loading
refreshDashboard();
checkHealth();
loadVersion();

// Periodically check application availability
setInterval(checkHealth, 15000);
