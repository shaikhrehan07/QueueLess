
# 🚀 QueueLess — Virtual Queue Management System

![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?style=for-the-badge&logo=mysql&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![EJS](https://img.shields.io/badge/EJS-B4CA65?style=for-the-badge)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)

## 📌 Overview

QueueLess is a full-stack virtual queue management system designed to reduce physical waiting time and improve the customer experience at service-based businesses.

Instead of standing in long queues, customers can join a virtual queue, generate a digital token, track their position, and view their estimated waiting time.

The platform also provides an administrative dashboard for managing businesses, services, queues, and customer tokens.

## 🎯 Problem Statement

Traditional queue management systems often require customers to wait physically for their turn, resulting in:

- Long waiting times
- Overcrowding at service locations
- Uncertainty about service availability
- Poor customer experience
- Inefficient queue management

QueueLess addresses these challenges by digitizing the queue management process.

## ✨ Key Features

### 👤 Customer Features

- Customer registration and authentication
- Browse available businesses and services
- Generate digital queue tokens
- Live queue status tracking
- Estimated waiting time calculation
- View the number of customers ahead
- Cancel waiting tokens
- View active tokens and token history
- Update profile information
- Change account password

### 🛠️ Admin Features

- Secure administrator authentication
- Dedicated administrative dashboard
- Add, edit, and delete businesses
- Manage multiple services
- Manage service-specific queues
- Start, complete, and skip customer tokens
- Monitor queue statistics
- View token history
- Prevent deletion of businesses or services with active tokens

### ⚡ Queue Management Features

- Automatic token generation
- Live status updates through periodic API polling
- Service-specific queue management
- Transaction-based token allocation
- Duplicate active token prevention
- Unique token numbers within each queue
- Database-level integrity constraints
- Estimated waiting time calculation

## 💻 Technology Stack

| Category | Technologies |
|----------|-------------|
| Frontend | HTML5, CSS3, JavaScript |
| Template Engine | EJS |
| Backend | Node.js, Express.js |
| Database | MySQL |
| Database Driver | mysql2 |
| Authentication | Express Session, bcrypt |
| Session Storage | express-mysql-session |
| Security | Helmet, CSRF Protection, Rate Limiting |
| Environment Configuration | dotenv |
| Version Control | Git, GitHub |
| Development Tools | VS Code, MySQL Workbench |

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[Customer] --> C[EJS User Interface]
    B[Administrator] --> C
    C --> D[Express.js Server]
    D --> E[Security and Authentication Middleware]
    E --> F[Customer Routes]
    E --> G[Admin Routes]
    F --> H[Database Access Layer]
    G --> H
    H --> I[(MySQL Database)]
    D --> J[Persistent Session Store]
    J --> I
```

QueueLess follows a modular client-server architecture that separates routing, authentication, database access, validation, and presentation logic.

## 🗄️ Database Architecture

The database consists of six relational tables.

| Table | Purpose |
|-------|---------|
| businesses | Stores business information |
| services | Stores services offered by businesses |
| queue | Maintains service-specific queue information |
| tokens | Stores customer tokens and their statuses |
| user | Stores customer and administrator accounts |
| sessions | Stores persistent login sessions |

### Entity Relationship Diagram

```mermaid
erDiagram
    BUSINESSES ||--o{ SERVICES : offers
    SERVICES ||--o| QUEUE : has
    QUEUE ||--o{ TOKENS : contains
    USER o|--o{ TOKENS : generates

    BUSINESSES {
        int id PK
        varchar name
        varchar type
        varchar address
    }

    SERVICES {
        int id PK
        int business_id FK
        varchar name
        int avg_time
    }

    QUEUE {
        int id PK
        int service_id FK
        int current_token
        int last_token
    }

    TOKENS {
        int id PK
        int queue_id FK
        int user_id FK
        int token_number
        enum status
        timestamp created_at
    }

    USER {
        int id PK
        varchar name
        varchar email
        varchar password
        enum role
    }

    SESSIONS {
        varchar session_id PK
        int expires
        mediumtext data
    }
```

### Database Integrity

- Primary and foreign key constraints
- Unique email addresses
- One queue per service
- Unique token numbers within each queue
- One active token per customer within a queue
- Transaction-based queue operations
- Referential integrity using foreign key actions

## 🔄 Queue Workflow

```mermaid
flowchart TD
    A[Customer Login] --> B[Select Business]
    B --> C[Select Service]
    C --> D[Join Virtual Queue]
    D --> E[Generate Token]
    E --> F[Waiting]
    F --> G[Servicing]
    F --> H[Cancelled]
    G --> I[Completed]
    G --> J[Skipped]
```

### Token Statuses

| Status | Description |
|--------|-------------|
| Waiting | Customer is waiting for their turn |
| Servicing | Customer is currently being served |
| Completed | Service has been completed |
| Skipped | Customer token has been skipped |
| Cancelled | Customer has cancelled the waiting token |

## 🔐 Security Features

QueueLess implements multiple security measures to protect user accounts, sessions, and database operations.

- Password hashing using bcrypt
- Role-based access control
- Customer and administrator authorization
- Session regeneration after successful login
- Persistent MySQL session storage
- HTTP-only session cookies
- Secure cookies in production
- CSRF token validation
- Login rate limiting
- Helmet security headers
- Content Security Policy
- Server-side input validation
- Parameterized SQL queries
- Environment-based credential management
- TLS-enabled MySQL connections
- Database transaction management

## 📁 Project Structure

```text
QueueLess/
│
├── config/
│   ├── db.js
│   ├── dbConfig.js
│   └── queueDb.js
│
├── middleware/
│   ├── authMiddleware.js
│   ├── csrfProtection.js
│   ├── customerAuth.js
│   └── rateLimiter.js
│
├── public/
│   ├── css/
│   │   └── style.css
│   └── js/
│       ├── add-business.js
│       ├── confirmations.js
│       ├── queue.js
│       └── script.js
│
├── routes/
│   ├── AdminRoutes.js
│   └── userRoutes.js
│
├── utils/
│   └── validators.js
│
├── views/
│   ├── admin/
│   │   ├── add-business.ejs
│   │   ├── add-service.ejs
│   │   ├── dashboard.ejs
│   │   ├── edit-business.ejs
│   │   ├── edit-service.ejs
│   │   ├── history.ejs
│   │   └── manage-business.ejs
│   │
│   ├── customer-login.ejs
│   ├── home.ejs
│   ├── login.ejs
│   ├── my-tokens.ejs
│   ├── profile.ejs
│   ├── queue.ejs
│   ├── register.ejs
│   └── services.ejs
│
├── .env.example
├── .gitignore
├── app.js
├── createAdmin.js
├── package.json
├── package-lock.json
├── schema.sql
└── README.md
```

## ⚙️ Installation and Setup

### Prerequisites

Make sure the following tools are installed:

- Node.js 22.x
- npm
- MySQL 8.0 or compatible MySQL version
- Git
- MySQL Workbench (optional)

### 1. Clone the Repository

```bash
git clone https://github.com/shaikhrehan07/QueueLess.git
cd QueueLess
```

### 2. Install Dependencies

```bash
npm ci
```

### 3. Create the Database

Open MySQL Workbench or the MySQL command-line client.

```sql
CREATE DATABASE queueless
CHARACTER SET utf8mb4
COLLATE utf8mb4_0900_ai_ci;

USE queueless;
```

Open and execute the `schema.sql` file in the newly created database.

The schema automatically creates the six required tables, relationships, and integrity constraints.

### 4. Configure Environment Variables

Create a `.env` file in the root directory using `.env.example` as a reference.

```env
PORT=3000

DB_HOST=localhost
DB_PORT=3306
DB_USER=your_database_user
DB_PASSWORD=your_database_password
DB_NAME=queueless
DB_SSL_CA=./certs/ca.pem

SESSION_SECRET=your_random_session_secret
NODE_ENV=development

ADMIN_NAME=Admin
ADMIN_EMAIL=your_admin_email
ADMIN_PASSWORD=your_strong_admin_password
```

Generate a secure session secret using:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Copy the generated value into `SESSION_SECRET`.

Use a dedicated database account with the permissions required by the application rather than using the MySQL root account in production.

### 5. Configure MySQL TLS Certificate

Create a `certs` directory in the project root.

Place the trusted MySQL CA certificate inside it:

```text
certs/ca.pem
```

Alternatively, configure `DB_SSL_CA` with the correct path to your database provider's CA certificate.

The certificate must be readable by the Node.js application.

Production database connections require certificate and hostname verification. The local development configuration should only be used with a trusted local database.

### 6. Create an Administrator Account

Configure the administrator credentials in your `.env` file.

Use a strong, unique password containing at least 16 characters and no more than 72 UTF-8 bytes.

Run:

```bash
node createAdmin.js
```

Remove the administrator password from the environment file after the account has been created if it is no longer required.

### 7. Start the Application

```bash
npm start
```

For development mode:

```bash
npm run dev
```

### 8. Access the Application

Customer Portal:

http://localhost:3000

Admin Portal:

http://localhost:3000/admin/login

## 📊 Main Application Routes

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/` | View available businesses |
| GET | `/register` | Customer registration page |
| POST | `/register` | Register a customer |
| GET | `/login` | Customer login page |
| POST | `/login` | Authenticate customer |
| GET | `/services/:businessId` | View business services |
| POST | `/queue/:serviceId` | Join a virtual queue |
| GET | `/queue/status/:queueId/:token` | Track token status |
| GET | `/api/queue/:queueId/:token` | Retrieve live queue information |
| GET | `/my-tokens` | View customer tokens |
| POST | `/queue/cancel/:tokenId` | Cancel a waiting token |
| GET | `/profile` | View customer profile |
| POST | `/profile/update` | Update profile |
| POST | `/profile/change-password` | Change password |
| POST | `/logout` | Customer logout |
| GET | `/admin/login` | Admin login page |
| GET | `/admin/dashboard` | Admin dashboard |
| POST | `/admin/next/:queueId` | Advance or complete service |
| POST | `/admin/skip/:queueId` | Skip current token |
| POST | `/admin/logout` | Admin logout |

Protected routes require an authenticated session. State-changing requests require a valid CSRF token.

## 🧠 Technical Concepts Implemented

- REST-style API endpoints
- Express.js routing and middleware
- Server-side rendering using EJS
- Asynchronous JavaScript
- Relational database design
- SQL joins and subqueries
- Database connection pooling
- Database transactions and row-level locking
- Generated columns and unique constraints
- Session-based authentication
- Role-based authorization
- Password hashing
- Client-side API polling
- Server-side validation
- Environment-based configuration

## 🌍 Real-World Applications

QueueLess can be adapted for:

- Hospitals and clinics
- Salons and beauty parlours
- Banks
- Government offices
- Restaurants
- Customer service centres
- College administrative offices
- Vehicle service centres


## 📸 Application Screenshots

### 🏠 Home Page

Browse available businesses and explore their services.

![Home Page](screenshots/home.png)

### 🔐 Customer Authentication

Secure customer registration and login.

| Customer Login | Customer Registration |
|:---:|:---:|
| ![Login](screenshots/customer-login.png) | ![Registration](screenshots/register.png) |

### 🏪 Business Services

Explore available services and join a virtual queue.

![Business Services](screenshots/services.png)

### ⏳ Live Queue Tracking

Track token status, queue position, and estimated waiting time.

![Live Queue Tracking](screenshots/live-queue.png)

### 🎟️ My Tokens

Manage active tokens and view previous token history.

![My Tokens](screenshots/my-tokens.png)

### 👤 Customer Profile

Manage personal information and account settings.

![Customer Profile](screenshots/profile.png)

### 📊 Admin Dashboard

Monitor queues, manage customer tokens, and view queue statistics.

![Admin Dashboard](screenshots/admin-dashboard.png)

### ⚙️ Business Management

Manage businesses, services, and their associated queues.

![Business Management](screenshots/manage-business.png)
 
## 🚀 Deployment Status

## 🌐 Live Demo

QueueLess is deployed on Railway and accessible online.

🔗 **Live Website:** [Launch QueueLess](https://queueless-production-0d2750b2.up.railway.app)

> The application is currently hosted using Railway trial credits. Availability may depend on hosting limits.


## 🔮 Future Enhancements

- Real-time updates using WebSockets
- SMS and email notifications
- QR code-based queue joining
- Business-specific administrator accounts
- Appointment scheduling
- Advanced analytics dashboard
- Intelligent waiting time prediction
- Multi-location business management
- Redis-based caching and rate limiting
- Docker-based deployment

## 📚 Learning Outcomes

Developing QueueLess helped me gain practical experience in:

- Building a complete full-stack web application
- Designing relational databases
- Implementing secure authentication and authorization
- Handling concurrent database operations
- Developing queue management algorithms
- Managing sessions and application security
- Organizing a modular backend architecture
- Using Git and GitHub for version control
- Preparing an application for production deployment

## 👨‍💻 Author

**Shaikh Rehan**

Third-Year B.Tech Computer Engineering Student

P.E.S. Modern College of Engineering, Pune

Interested in Backend Development, Full-Stack Development, and scalable web applications.

GitHub: [shaikhrehan07](https://github.com/shaikhrehan07)

---

⭐ If you find this project useful, consider giving the repository a star.

**Built with Node.js, Express.js, EJS, and MySQL.**
