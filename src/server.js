const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Redis = require('ioredis');

const app = express();
app.set('trust proxy', true);
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key-123-ai-task-manager';

// Middleware
app.use(helmet({ contentSecurityPolicy: false })); // Use Helmet to secure Express headers
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../public')));

// Rate Limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Limit each IP to 1000 requests per windowMs
  message: { success: false, message: 'Too many requests, please try again later.' },
  keyGenerator: (req) => {
    return req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';
  },
  validate: false
});
app.use('/api/', apiLimiter);

// ---------------- DATABASE SETUP ----------------
let useMongo = false;
let User;
let Task;

const MONGODB_URI = process.env.MONGODB_URI || (process.env.NETLIFY === 'true' ? null : 'mongodb://localhost:27017/ai_task_manager');

if (MONGODB_URI) {
  mongoose.connect(MONGODB_URI, { 
    useNewUrlParser: true, 
    useUnifiedTopology: true,
    serverSelectionTimeoutMS: 5000 // 5 seconds timeout
  })
  .then(() => {
    console.log('✅ Connected to MongoDB');
    useMongo = true;
    seedDefaultUsers();
  })
  .catch(err => {
    console.warn('⚠️ MongoDB connection failed. Falling back to in-memory mock database.');
  });
} else {
  console.log('ℹ️ No MONGODB_URI provided. Running in mock database mode.');
}

// Seed default users in MongoDB if empty
async function seedDefaultUsers() {
  try {
    const count = await User.countDocuments({});
    if (count === 0) {
      console.log('🌱 MongoDB User collection is empty. Seeding default demo accounts...');
      const adminUser = new User({
        email: 'admin@aitaskmanager.ai',
        password: bcrypt.hashSync('demo123', 10),
        name: 'Developer Profile',
        jobTitle: 'System Administrator',
        department: 'Engineering'
      });
      const demoUser = new User({
        email: 'demo@aitaskmanager.ai',
        password: bcrypt.hashSync('demo123', 10),
        name: 'Developer Profile',
        jobTitle: 'System Administrator',
        department: 'Engineering'
      });
      await adminUser.save();
      await demoUser.save();
      console.log('🌱 Seeding complete! Login with: demo@aitaskmanager.ai / demo123');
    }
  } catch (err) {
    console.error('Failed to seed default users:', err);
  }
}

// Schema definitions
const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  name: { type: String, required: true },
  jobTitle: { type: String, default: 'System Administrator' },
  department: { type: String, default: 'Engineering' },
  createdAt: { type: Date, default: Date.now }
});

const taskSchema = new mongoose.Schema({
  name: { type: String, required: true }, // Title of the task
  description: { type: String, default: '' }, // Input text
  operationType: { type: String, default: 'Uppercase' }, // Uppercase, Lowercase, Reverse, Word Count
  status: { type: String, enum: ['pending', 'running', 'success', 'failed'], default: 'pending' },
  progress: { type: Number, default: 0 },
  result: { type: String, default: '' },
  logs: { type: [String], default: [] },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
  assignee: { type: String, default: 'Developer Profile' }
});

User = mongoose.model('User', userSchema);
Task = mongoose.model('Task', taskSchema);

// In-Memory Database Fallbacks
let mockUsers = [
  {
    id: 'user_001',
    email: 'admin@aitaskmanager.ai',
    // hashed version of 'demo123'
    password: bcrypt.hashSync('demo123', 10),
    name: 'Developer Profile',
    jobTitle: 'System Administrator',
    department: 'Engineering'
  },
  {
    id: 'user_002',
    email: 'demo@aitaskmanager.ai',
    // hashed version of 'demo123'
    password: bcrypt.hashSync('demo123', 10),
    name: 'Developer Profile',
    jobTitle: 'System Administrator',
    department: 'Engineering'
  }
];

let mockTasks = [
  {
    id: 'TASK-001',
    name: 'Data Pipeline Processing',
    description: 'Initial log dataset for testing pipelining pipelines.',
    operationType: 'Uppercase',
    status: 'running',
    progress: 65,
    createdAt: '2026-07-13T10:30:00Z',
    updatedAt: new Date().toISOString(),
    assignee: 'Developer Profile',
    logs: ['[INFO] Starting data pipeline...', '[INFO] Processing batch 1 of 10...'],
    result: ''
  },
  {
    id: 'TASK-002',
    name: 'Model Training Job',
    description: 'Training task parameter dataset text.',
    operationType: 'Reverse String',
    status: 'pending',
    progress: 0,
    createdAt: '2026-07-13T09:00:00Z',
    updatedAt: new Date().toISOString(),
    assignee: 'ML Engineer',
    logs: [],
    result: ''
  },
  {
    id: 'TASK-003',
    name: 'Data Validation',
    description: 'sample processing content validator text',
    operationType: 'Word Count',
    status: 'success',
    progress: 100,
    createdAt: '2026-07-12T15:30:00Z',
    updatedAt: '2026-07-12T16:45:00Z',
    assignee: 'Developer Profile',
    logs: ['[INFO] Validation completed successfully', '[SUCCESS] All checks passed'],
    result: '4'
  }
];

// ---------------- REDIS SETUP & WORKER SIMULATOR ----------------
let redis = null;
let useRedis = false;

const REDIS_URI = process.env.REDIS_URI || (process.env.NETLIFY === 'true' ? null : 'redis://localhost:6379');
if (REDIS_URI) {
  try {
    redis = new Redis(REDIS_URI, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 3000
    });
    redis.on('connect', () => {
      console.log('✅ Connected to Redis Queue');
      useRedis = true;
    });
    redis.on('error', (err) => {
      // Suppress continuous logger error outputs locally
    });
  } catch (e) {
    console.warn('⚠️ Redis connection failed. Local simulation enabled.');
  }
} else {
  console.log('ℹ️ No REDIS_URI provided. Running in local simulation mode.');
}

// In-Memory Asynchronous Worker Simulator (Enables worker features locally without running Redis/Mongo)
function simulateLocalWorker(taskId) {
  console.log(`[Simulator] Beginning processing sequence for Task: ${taskId}`);
  setTimeout(async () => {
    let task = null;
    if (useMongo) {
      task = await Task.findById(taskId);
    } else {
      task = mockTasks.find(t => t.id === taskId);
    }

    if (!task) return;

    // Phase 1: Running
    task.status = 'running';
    task.progress = 35;
    task.logs.push('[INFO] Task popped from queue by background consumer.');
    task.logs.push('[INFO] Status changes to RUNNING.');
    task.updatedAt = new Date().toISOString();
    if (useMongo) await Task.updateOne({ _id: taskId }, { $set: { status: 'running', progress: 35, logs: task.logs, updatedAt: task.updatedAt } });

    setTimeout(async () => {
      // Phase 2: Processing
      task.progress = 75;
      task.logs.push(`[INFO] Executing operation type: ${task.operationType || 'Uppercase'}`);
      task.logs.push(`[INFO] Processing text content: "${task.description}"`);
      task.updatedAt = new Date().toISOString();
      if (useMongo) await Task.updateOne({ _id: taskId }, { $set: { progress: 75, logs: task.logs, updatedAt: task.updatedAt } });

      setTimeout(async () => {
        // Phase 3: Success Completion
        let resultText = '';
        const op = (task.operationType || 'Uppercase').toLowerCase();
        const input = task.description || '';

        if (op === 'uppercase') {
          resultText = input.toUpperCase();
        } else if (op === 'lowercase') {
          resultText = input.toLowerCase();
        } else if (op === 'reverse string' || op === 'reverse') {
          resultText = input.split('').reverse().join('');
        } else if (op === 'word count' || op === 'wordcount') {
          resultText = String(input.trim().split(/\s+/).filter(Boolean).length);
        } else {
          resultText = input;
        }

        task.status = 'success';
        task.progress = 100;
        task.result = resultText;
        task.logs.push(`[SUCCESS] Execution finished. Output: "${resultText}"`);
        task.logs.push('[INFO] Status set to SUCCESS.');
        task.updatedAt = new Date().toISOString();

        if (useMongo) {
          await Task.updateOne({ _id: taskId }, { 
            $set: { 
              status: 'success', 
              progress: 100, 
              result: resultText, 
              logs: task.logs, 
              updatedAt: task.updatedAt 
            } 
          });
        }
        console.log(`[Simulator] Task completed: ${taskId}`);
      }, 1500);
    }, 1000);
  }, 1000);
}


// ---------------- JWT AUTH MIDDLEWARE ----------------
const authMiddleware = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  let token = null;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  }

  // Fallback to query param if needed
  if (!token && req.query.token) {
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication required. No token provided.' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ success: false, message: 'Invalid or expired token.' });
    }
    req.user = decoded;
    next();
  });
};


// ---------------- ROUTES - AUTHENTICATION ----------------
app.post('/api/auth/register', async (req, res) => {
  const { email, password, name } = req.body;

  if (!email || !password || !name) {
    return res.status(400).json({ success: false, message: 'Please provide email, password, and name' });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);

    if (useMongo) {
      const existingUser = await User.findOne({ email });
      if (existingUser) {
        return res.status(400).json({ success: false, message: 'Email address already registered' });
      }
      const newUser = new User({ email, password: hashedPassword, name });
      await newUser.save();
    } else {
      const existingUser = mockUsers.find(u => u.email === email);
      if (existingUser) {
        return res.status(400).json({ success: false, message: 'Email address already registered' });
      }
      mockUsers.push({
        id: `user_${mockUsers.length + 1}`,
        email,
        password: hashedPassword,
        name,
        jobTitle: 'System Administrator',
        department: 'Engineering'
      });
    }

    res.status(201).json({ success: true, message: 'Registration successful' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Internal server error during registration' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Please fill in all credentials' });
  }

  try {
    let targetUser = null;
    if (useMongo) {
      targetUser = await User.findOne({ email });
    } else {
      targetUser = mockUsers.find(u => u.email === email);
    }

    if (!targetUser) {
      return res.status(400).json({ success: false, message: 'Incorrect email or password' });
    }

    const isMatch = await bcrypt.compare(password, targetUser.password);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Incorrect email or password' });
    }

    const token = jwt.sign(
      { userId: targetUser._id || targetUser.id, email: targetUser.email, name: targetUser.name },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      message: 'Authentication successful',
      token,
      user: {
        email: targetUser.email,
        name: targetUser.name,
        role: targetUser.role || 'Admin',
        jobTitle: targetUser.jobTitle,
        department: targetUser.department
      }
    });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Authentication error' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
});

// Helper for testing token connection status
app.get('/api/auth/status', authMiddleware, (req, res) => {
  res.json({ success: true, isAuthenticated: true, user: req.user });
});


// ---------------- ROUTES - USER SETTINGS ----------------
app.get('/api/settings', authMiddleware, async (req, res) => {
  try {
    let targetUser = null;
    if (useMongo) {
      targetUser = await User.findOne({ email: req.user.email });
    } else {
      targetUser = mockUsers.find(u => u.email === req.user.email);
    }
    
    if (targetUser) {
      res.json({
        success: true,
        data: {
          name: targetUser.name,
          email: targetUser.email,
          jobTitle: targetUser.jobTitle,
          department: targetUser.department
        }
      });
    } else {
      res.status(404).json({ success: false, message: 'Profile details not found' });
    }
  } catch (e) {
    res.status(550).json({ success: false, message: 'Settings read failure' });
  }
});

app.put('/api/settings', authMiddleware, async (req, res) => {
  const { name, email, jobTitle, department } = req.body;
  try {
    if (useMongo) {
      const updateData = {};
      if (name) updateData.name = name;
      if (email) updateData.email = email;
      if (jobTitle) updateData.jobTitle = jobTitle;
      if (department) updateData.department = department;

      const updatedUser = await User.findOneAndUpdate(
        { email: req.user.email },
        { $set: updateData },
        { new: true }
      );
      
      if (updatedUser) {
        res.json({ success: true, data: updatedUser });
      } else {
        res.status(404).json({ success: false, message: 'Profile not found' });
      }
    } else {
      const idx = mockUsers.findIndex(u => u.email === req.user.email);
      if (idx !== -1) {
        if (name) mockUsers[idx].name = name;
        if (email) mockUsers[idx].email = email;
        if (jobTitle) mockUsers[idx].jobTitle = jobTitle;
        if (department) mockUsers[idx].department = department;
        res.json({ success: true, data: mockUsers[idx] });
      } else {
        res.status(404).json({ success: false, message: 'Profile not found' });
      }
    }
  } catch (err) {
    res.status(500).json({ success: false, message: 'Profile update failure' });
  }
});


// ---------------- ROUTES - TASKS MANAGEMENT ----------------
app.get('/api/tasks', authMiddleware, async (req, res) => {
  try {
    const userAssignee = req.user.name || 'Developer Profile';
    if (useMongo) {
      const tasks = await Task.find({ assignee: userAssignee }).sort({ createdAt: -1 });
      res.json({ success: true, data: tasks });
    } else {
      const tasks = mockTasks.filter(t => t.assignee === userAssignee);
      res.json({ success: true, data: tasks });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to retrieve tasks list' });
  }
});

app.get('/api/tasks/:id', authMiddleware, async (req, res) => {
  const taskId = req.params.id;
  const userAssignee = req.user.name || 'Developer Profile';
  try {
    if (useMongo) {
      // Allow searching by DB ObjectId or mock strings
      let query = {};
      if (mongoose.Types.ObjectId.isValid(taskId)) {
        query = { _id: taskId, assignee: userAssignee };
      } else {
        // Fallback search field
        query = { name: { $regex: taskId, $options: 'i' }, assignee: userAssignee };
      }

      const task = await Task.findOne(query);
      if (task) {
        res.json({ success: true, data: task });
      } else {
        res.status(404).json({ success: false, message: 'Task record not found' });
      }
    } else {
      const task = mockTasks.find(t => t.id === taskId && t.assignee === userAssignee);
      if (task) {
        res.json({ success: true, data: task });
      } else {
        res.status(404).json({ success: false, message: 'Task record not found' });
      }
    }
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error retrieving task details' });
  }
});

app.post('/api/tasks', authMiddleware, async (req, res) => {
  const { name, description, operationType } = req.body;

  if (!name) {
    return res.status(400).json({ success: false, message: 'Task name is required' });
  }

  try {
    let newTask = null;
    const op = operationType || 'Uppercase';

    if (useMongo) {
      newTask = new Task({
        name,
        description: description || '',
        operationType: op,
        status: 'pending',
        progress: 0,
        logs: ['[INFO] Task initialized with status PENDING.'],
        assignee: req.user.name || 'Developer Profile'
      });
      await newTask.save();
    } else {
      newTask = {
        id: `TASK-${String(mockTasks.length + 1).padStart(3, '0')}`,
        name,
        description: description || '',
        operationType: op,
        status: 'pending',
        progress: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        assignee: req.user.name || 'Developer Profile',
        logs: ['[INFO] Task initialized with status PENDING.'],
        result: ''
      };
      mockTasks.push(newTask);
    }

    const taskId = useMongo ? newTask._id.toString() : newTask.id;

    // Queue Task or Simulate
    if (useRedis) {
      const payload = JSON.stringify({
        taskId,
        name: newTask.name,
        input: newTask.description,
        operation: newTask.operationType
      });
      await redis.lpush('tasks_queue', payload);
      
      // Log queuing event
      if (useMongo) {
        await Task.updateOne(
          { _id: taskId },
          { $push: { logs: '[INFO] Task pushed to Redis queue.' } }
        );
      } else {
        newTask.logs.push('[INFO] Task pushed to Redis queue.');
      }
    } else {
      // Redis offline, launch local asynchronous worker simulator
      simulateLocalWorker(taskId);
    }

    res.status(201).json({ success: true, data: newTask });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to build task' });
  }
});

app.put('/api/tasks/:id', authMiddleware, async (req, res) => {
  const taskId = req.params.id;
  const { status, progress, result, logs } = req.body;

  try {
    if (useMongo) {
      const updateObj = {};
      if (status) updateObj.status = status;
      if (progress !== undefined) updateObj.progress = progress;
      if (result !== undefined) updateObj.result = result;
      
      let task = null;
      if (mongoose.Types.ObjectId.isValid(taskId)) {
        if (logs) {
          task = await Task.findByIdAndUpdate(
            taskId,
            { $set: updateObj, $push: { logs: { $each: logs } } },
            { new: true }
          );
        } else {
          task = await Task.findByIdAndUpdate(taskId, { $set: updateObj }, { new: true });
        }
      }
      
      if (task) {
        res.json({ success: true, data: task });
      } else {
        res.status(404).json({ success: false, message: 'Task not found' });
      }
    } else {
      const task = mockTasks.find(t => t.id === taskId);
      if (task) {
        if (status) task.status = status;
        if (progress !== undefined) task.progress = progress;
        if (result !== undefined) task.result = result;
        if (logs) task.logs.push(...logs);
        task.updatedAt = new Date().toISOString();
        res.json({ success: true, data: task });
      } else {
        res.status(404).json({ success: false, message: 'Task not found' });
      }
    }
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update task properties' });
  }
});


// ---------------- ROUTES - DASHBOARD STATISTICS ----------------
app.get('/api/dashboard/stats', authMiddleware, async (req, res) => {
  try {
    const userAssignee = req.user.name || 'Developer Profile';
    let stats = {};
    if (useMongo) {
      const userTasks = await Task.find({ assignee: userAssignee });
      stats = {
        totalTasks: userTasks.length,
        activeTasks: userTasks.filter(t => t.status === 'running').length,
        completedTasks: userTasks.filter(t => t.status === 'success').length,
        failedTasks: userTasks.filter(t => t.status === 'failed').length,
        queuedTasks: userTasks.filter(t => t.status === 'pending').length,
        systemHealth: 98,
        uptime: '99.9%'
      };
    } else {
      const userTasks = mockTasks.filter(t => t.assignee === userAssignee);
      stats = {
        totalTasks: userTasks.length,
        activeTasks: userTasks.filter(t => t.status === 'running').length,
        completedTasks: userTasks.filter(t => t.status === 'success').length,
        failedTasks: userTasks.filter(t => t.status === 'failed').length,
        queuedTasks: userTasks.filter(t => t.status === 'pending').length,
        systemHealth: 98,
        uptime: '99.9%'
      };
    }
    res.json({ success: true, data: stats, useMongo, useRedis });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to read statistics metrics' });
  }
});


// ---------------- PAGE ROUTING FALLBACKS ----------------
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/pages/login.html'));
});

app.get('/register', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/pages/register.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/pages/dashboard-new.html'));
});

app.get('/tasks', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/pages/tasks.html'));
});

app.get('/task/:id', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/pages/task-details.html'));
});


app.get('/settings', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/pages/settings.html'));
});

app.get('/monitoring', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/pages/monitoring.html'));
});

app.get('/profile', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/pages/profile.html'));
});

app.get('/docs', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/pages/docs.html'));
});

// Start Server if run directly
if (process.env.NETLIFY !== 'true' && (!process.env.LAMBDA_TASK_ROOT || require.main === module)) {
  app.listen(PORT, () => {
    console.log(`\n🚀 AI Task Manager Server running on http://localhost:${PORT}`);
    console.log(`📊 Dashboard: http://localhost:${PORT}/dashboard`);
    console.log(`🔐 Login: http://localhost:${PORT}/login`);
  });
}

module.exports = app;
