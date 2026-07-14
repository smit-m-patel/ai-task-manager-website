# AI Task Manager - Enterprise Task Processing Platform

A production-ready web application for managing high-throughput AI task processing with real-time monitoring and enterprise-grade reliability.

## Features

- **Real-time Dashboard**: Monitor system health, task progress, and performance metrics
- **Task Orchestration**: Create, manage, and monitor complex AI tasks across distributed infrastructure
- **Advanced Logging**: Comprehensive task logs with search capabilities and streaming analytics
- **Enterprise Design**: Modern, professional UI following Material Design 3 principles
- **Responsive Layout**: Works seamlessly on desktop, tablet, and mobile devices
- **Authentication**: Secure login system with session management
- **RESTful API**: Complete backend API for all operations

## Tech Stack

- **Frontend**: HTML5, Tailwind CSS, Vanilla JavaScript
- **Backend**: Node.js with Express.js
- **Database**: Mock data (easily extensible with any database)
- **Styling**: Tailwind CSS with custom color system
- **Typography**: Inter (UI) + JetBrains Mono (code/data)

## Project Structure

```
ai-task-manager/
├── src/
│   └── server.js          # Express server and API routes
├── public/
│   ├── index.html         # Homepage
│   ├── js/
│   │   └── app.js         # Shared utilities
│   └── pages/
│       ├── login.html     # Login page
│       ├── dashboard.html # Dashboard
│       ├── tasks.html     # Task management
│       ├── logs.html      # System logs
│       └── task-details.html # Task details view
├── package.json           # Dependencies
└── README.md             # This file
```

## Installation

### Prerequisites
- Node.js 14+ installed on your system
- npm (comes with Node.js)

### Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Start the server**:
   ```bash
   npm start
   ```

3. **Open in browser**:
   ```
   http://localhost:3000
   ```

## Usage

### Navigation

- **Home** (`/`): Main landing page with feature overview
- **Login** (`/login`): Authentication page
  - Demo credentials: `admin@aitaskmanager.ai` / `demo123`
- **Dashboard** (`/dashboard`): System health and task overview
- **Tasks** (`/tasks`): Task management and creation
- **Task Details** (`/task/:id`): Detailed task view with logs
- **Logs** (`/logs`): Real-time system logs

### Create a Task

1. Navigate to the Tasks page
2. Click "Create Task" button
3. Enter task name and description
4. Click "Create Task"

### Monitor Tasks

- Dashboard shows real-time statistics
- View task progress and status
- Filter tasks by status (All, Running, Completed, Queued)
- Search tasks by ID or name

### View Logs

- Navigate to Logs page to see real-time system logs
- Download logs as text file
- Filter logs by search term
- Auto-scroll functionality for live monitoring

## API Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout

### Tasks
- `GET /api/tasks` - List all tasks
- `GET /api/tasks/:id` - Get task details
- `POST /api/tasks` - Create new task
- `PUT /api/tasks/:id` - Update task

### Dashboard
- `GET /api/dashboard/stats` - Get dashboard statistics

## Customization

### Color System

Edit colors in the Tailwind config (found in each HTML page):
- Primary: `#002b58` (Deep Indigo)
- Success: `#07972B` (Emerald)
- Warning: `#F59E0B` (Amber)
- Error: `#DC2626` (Red)

### Typography

- UI Text: Inter font family
- Code/Data: JetBrains Mono font family

### Sidebar Navigation

Modify navigation links in `public/pages/*.html` to add/remove menu items.

## Performance

- Lightweight: ~200KB total static files
- Fast load times with Tailwind CSS
- Efficient API responses with JSON
- Real-time updates every 3-5 seconds

## Browser Support

- Chrome/Edge 90+
- Firefox 88+
- Safari 14+

## Deployment

### Heroku

```bash
heroku create your-app-name
git push heroku main
heroku open
```

### Docker

Create a `Dockerfile`:
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
```

Build and run:
```bash
docker build -t ai-task-manager .
docker run -p 3000:3000 ai-task-manager
```

## Environment Variables

Create a `.env` file:
```
PORT=3000
NODE_ENV=development
```

## Troubleshooting

### Port already in use
Change the port in `.env` or use:
```bash
PORT=3001 npm start
```

### Module not found
Reinstall dependencies:
```bash
rm -rf node_modules package-lock.json
npm install
```

### CORS errors
The server includes CORS middleware configured for development.

## License

MIT License - Feel free to use for personal and commercial projects.

## Support

For issues or feature requests, please refer to the documentation or contact the support team.

## Version

Current Version: 1.2.4-stable

---

Built with ❤️ for enterprise AI task processing
