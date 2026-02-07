# Unbias - Bias Detection in Performance Reviews

## Quick Start

### Setup & Database Initialization

1. **Configure MongoDB** - Update `backend/.env`:
```
MONGODB_URI=mongodb+srv://<username>:<password>@your-cluster.mongodb.net/unbias?retryWrites=true&w=majority
JWT_SECRET=your_jwt_secret_key_here_min_32_chars
PORT=5000
```

2. **Install Dependencies**
```powershell
cd backend
npm install
cd ..
npm install
```

3. **Seed Initial Users** - Creates 4 test users in MongoDB:
```powershell
cd backend
node seed.js
```
Seeded credentials:
- annie@example.com / password123
- alice@example.com / password123
- bob@example.com / password123
- carol@example.com / password123

4. **Start Backend** (port 5000 or fallback):
```powershell
cd backend
npm run dev
```

5. **Start Frontend** (port 5173 or next available):
```powershell
npm run dev
```

Visit http://localhost:5173 - **Login page loads first**, only seeded/newly created users can sign in.

## Features

### 🔐 Authentication
- Real user signup with MongoDB + bcrypt password hashing
- JWT-based login (7-day expiration)
- Only seeded or newly created users can sign in

### 📄 PDF Upload & Analysis
- Drag-drop PDF uploads with text extraction
- OCR fallback for scanned PDFs
- Automatic bias term detection

### 🚨 Bias Detection
Flags biased terms commonly used against women:
- "aggressive" → suggest "assertive"
- "emotional" → suggest "expresses strong feelings"
- "difficult" → suggest "challenging"
- "stubborn" → suggest "resolute"
- "abrasive" → suggest "direct"

### 💾 Data Persistence
All analyses stored in MongoDB:
- User context (userId)
- Original review text
- Flagged terms with severity & impact scores
- Estimated salary impact per term

## API Endpoints

### Auth
```
POST /api/auth/signup    - { email, password, name }
POST /api/auth/login     - { email, password }
POST /api/auth/logout    - Logout endpoint
```

### Analysis
```
POST /api/analyze        - Upload PDF, detect bias, save to DB
GET /api/analyses        - List user's past analyses
GET /api/stats           - Global statistics
```

## Database Schema

**Users Collection**
```javascript
{
  _id: ObjectId,
  name: String,
  email: String (unique),
  password: String (bcrypt hashed),
  createdAt: Date
}
```

**Analyses Collection**
```javascript
{
  _id: ObjectId,
  userId: String,
  originalText: String,
  flaggedTerms: [
    { term, severity, suggestion, impact, count }
  ],
  totalImpact: Number,
  biasCount: Number,
  createdAt: Date
}
```

## Troubleshooting

### MongoDB Connection Error
- Verify internet connection
- Check MongoDB Atlas IP whitelist
- Backend will start anyway (non-fatal error)

### Port Already in Use
Backend tries ports 5000-5009. To free port 5000:
```powershell
taskkill /F /IM node.exe
```

### Frontend Can't Find Backend
Frontend auto-detects available backend port. If issues:
- Restart both processes
- Check: `Invoke-WebRequest http://localhost:5001`

## Project Structure
```
backend/
  ├── models/
  │   ├── User.js          # Auth schema (bcrypt hashing)
  │   └── AnalysisModel.js # Bias analysis storage
  ├── Analysis.js          # Bias detection logic
  ├── biasedTerms.json     # Editable term list
  ├── seed.js              # Initialize 4 users
  ├── server.js            # Express + endpoints
  └── .env                 # Config (not in repo)
src/
  ├── app/
  │   ├── App.tsx
  │   ├── components/
  │   │   ├── Login.tsx
  │   │   ├── Signup.tsx
  │   │   └── ...
  │   └── services/
  │       └── api.ts       # Real auth (no mocks)
  └── ...
```

## Workflow

1. **User** visits app → sees **login page**
2. **Sign in** with seeded creds OR **create new account**
3. **Upload PDF** performance review
4. **View bias analysis** (flagged terms, impact scores, suggestions)
5. **Analysis saved** to MongoDB (persisted with userId)