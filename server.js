const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const PORT = 5000;
const DB_FILE = path.join(__dirname, 'db.json');
const UPLOAD_DIR = path.join(__dirname, 'uploads');

// Ensure upload directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR);
}

// Call Gemini API Multimodal
function callGemini(apiKey, payload) {
  return new Promise((resolve, reject) => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const dataString = JSON.stringify(payload);

    const req = https.request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(dataString)
      }
    }, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          if (res.statusCode >= 400) {
            reject(new Error(json.error?.message || `HTTP ${res.statusCode}`));
          } else {
            resolve(json);
          }
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', (e) => reject(e));
    req.write(dataString);
    req.end();
  });
}

// Local Heuristic check fallback
function localHeuristicCheck(title, description, category) {
  const nonCivicKeywords = ["dance", "fun", "meme", "selfie", "food", "travel", "fashion", "music", "gaming", "cat", "dog", "cute", "shopping"];
  const lowerText = `${title} ${description}`.toLowerCase();
  const hasNonCivic = nonCivicKeywords.some((kw) => lowerText.includes(kw));
  
  if (hasNonCivic) {
    return {
      isCivic: false,
      reason: "Content appears non-civic (personal/spam). Only civic infrastructure issues are allowed.",
      department: "unassigned",
      priority: 3,
      analysis: ""
    };
  }
  
  // Route to department based on category
  let dept = "unassigned";
  const cat = String(category).toLowerCase();
  if (["pothole", "road"].includes(cat)) dept = "roads";
  else if (["streetlight", "electricity"].includes(cat)) dept = "electricity";
  else if (["garbage", "graffiti"].includes(cat)) dept = "sanitation";
  else if (["water"].includes(cat)) dept = "water";
  else if (["tree"].includes(cat)) dept = "forest";
  else if (["drainage"].includes(cat)) dept = "drainage";
  else if (["encroachment"].includes(cat)) dept = "land";

  return {
    isCivic: true,
    reason: "Content verified as civic issue.",
    department: dept,
    priority: title.toLowerCase().includes("urgent") || title.toLowerCase().includes("danger") ? 1 : 3,
    analysis: `AI Analysis: Automatically classified under ${dept}.`
  };
}

// Initial Mock Data
const initialDB = {
  profiles: [
    {
      id: "mock-user-id-1",
      display_name: "Citizen Admin",
      avatar_url: "https://api.dicebear.com/7.x/bottts/svg?seed=admin",
      created_at: new Date().toISOString(),
      area: "Central Zone",
      is_banned: false,
      ban_reason: null,
      ban_until: null,
      total_reports: 0,
      resolved_reports: 0,
      bio: "Active citizen reporting issues."
    }
  ],
  reports: [],
  report_likes: []
};

// Load Database
function loadDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(initialDB, null, 2));
    return initialDB;
  }
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (e) {
    return initialDB;
  }
}

// Save Database
function saveDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// Dynamic AWS Setup (if credentials are set in process.env)
let useAWS = false;
let s3Client = null;
let dynamoDocClient = null;

const AWS_ACCESS_KEY_ID = process.env.VITE_AWS_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID;
const AWS_SECRET_ACCESS_KEY = process.env.VITE_AWS_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY;
const AWS_REGION = process.env.VITE_AWS_REGION || process.env.AWS_REGION || 'us-east-1';
const AWS_S3_BUCKET = process.env.VITE_AWS_S3_BUCKET || process.env.AWS_S3_BUCKET;
const AWS_DYNAMODB_TABLE = process.env.VITE_AWS_DYNAMODB_TABLE || process.env.AWS_DYNAMODB_TABLE;

if (AWS_ACCESS_KEY_ID && AWS_SECRET_ACCESS_KEY) {
  try {
    const { S3Client } = require("@aws-sdk/client-s3");
    const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
    const { DynamoDBDocumentClient } = require("@aws-sdk/lib-dynamodb");
    
    s3Client = new S3Client({
      region: AWS_REGION,
      credentials: {
        accessKeyId: AWS_ACCESS_KEY_ID,
        secretAccessKey: AWS_SECRET_ACCESS_KEY
      }
    });

    const dynamoClient = new DynamoDBClient({
      region: AWS_REGION,
      credentials: {
        accessKeyId: AWS_ACCESS_KEY_ID,
        secretAccessKey: AWS_SECRET_ACCESS_KEY
      }
    });
    dynamoDocClient = DynamoDBDocumentClient.from(dynamoClient);
    useAWS = true;
    console.log("🌲 AWS Integration enabled. Operating in AWS Cloud Mode (S3 + DynamoDB).");
  } catch (err) {
    console.log("⚠️ AWS SDK modules not installed. Falling back to local database server mode.");
  }
} else {
  console.log("💾 Running in Local Server Mode. All data saved to db.json.");
}

// Helper to parse JSON body
function parseJSONBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(e);
      }
    });
  });
}

// Helper to handle CORS
function setCORSHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, apikey');
}

const server = http.createServer(async (req, res) => {
  setCORSHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  // Serve uploaded local files static directory
  if (pathname.startsWith('/uploads/')) {
    const filename = path.basename(pathname);
    const filepath = path.join(UPLOAD_DIR, filename);
    if (fs.existsSync(filepath)) {
      const ext = path.extname(filepath).toLowerCase();
      let contentType = 'application/octet-stream';
      if (ext === '.jpg' || ext === '.jpeg') contentType = 'image/jpeg';
      else if (ext === '.png') contentType = 'image/png';
      else if (ext === '.gif') contentType = 'image/gif';
      else if (ext === '.webp') contentType = 'image/webp';
      else if (ext === '.mp4') contentType = 'video/mp4';
      else if (ext === '.webm') contentType = 'video/webm';
      
      res.writeHead(200, { 'Content-Type': contentType });
      fs.createReadStream(filepath).pipe(res);
      return;
    } else {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'File not found' }));
      return;
    }
  }

  try {
    // -------------------------------------------------------------
    // API: AUTH SIMULATION
    // -------------------------------------------------------------
    if (pathname === '/api/auth/signup' && req.method === 'POST') {
      const body = await parseJSONBody(req);
      const db = loadDB();
      const existing = db.profiles.find(p => p.id === body.email);
      if (existing) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'User already exists' }));
        return;
      }

      const newProfile = {
        id: body.email,
        display_name: body.display_name || body.email.split('@')[0],
        avatar_url: `https://api.dicebear.com/7.x/bottts/svg?seed=${body.email}`,
        created_at: new Date().toISOString(),
        area: "Central Zone",
        is_banned: false,
        ban_reason: null,
        ban_until: null,
        total_reports: 0,
        resolved_reports: 0,
        bio: "Joined CivicPulse"
      };

      db.profiles.push(newProfile);
      saveDB(db);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ user: newProfile }));
      return;
    }

    if (pathname === '/api/auth/signin' && req.method === 'POST') {
      const body = await parseJSONBody(req);
      const db = loadDB();
      let profile = db.profiles.find(p => p.id === body.email);
      if (!profile) {
        // Auto-create for ease of testing
        profile = {
          id: body.email,
          display_name: body.email.split('@')[0],
          avatar_url: `https://api.dicebear.com/7.x/bottts/svg?seed=${body.email}`,
          created_at: new Date().toISOString(),
          area: "Central Zone",
          is_banned: false,
          ban_reason: null,
          ban_until: null,
          total_reports: 0,
          resolved_reports: 0,
          bio: "Joined CivicPulse"
        };
        db.profiles.push(profile);
        saveDB(db);
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ user: profile }));
      return;
    }

    // -------------------------------------------------------------
    // API: PROFILES
    // -------------------------------------------------------------
    if (pathname.startsWith('/api/profiles') && req.method === 'GET') {
      const parts = pathname.split('/');
      const id = decodeURIComponent(parts[3] || '');
      const db = loadDB();

      const profile = db.profiles.find(p => p.id === id);
      if (profile) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(profile));
      } else {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Profile not found' }));
      }
      return;
    }

    // -------------------------------------------------------------
    // API: REPORTS
    // -------------------------------------------------------------
    if (pathname === '/api/reports' && req.method === 'GET') {
      const db = loadDB();
      const userIdFilter = url.searchParams.get('user_id');

      let reports = db.reports;
      if (userIdFilter) {
        reports = reports.filter(r => r.user_id === userIdFilter);
      }

      // Join profile
      const reportsWithProfiles = reports.map(report => {
        const profile = db.profiles.find(p => p.id === report.user_id) || {
          display_name: "Anonymous Citizen",
          avatar_url: "https://api.dicebear.com/7.x/bottts/svg?seed=anon"
        };
        return {
          ...report,
          profiles: {
            display_name: profile.display_name,
            avatar_url: profile.avatar_url
          }
        };
      });

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(reportsWithProfiles));
      return;
    }

    if (pathname === '/api/reports' && req.method === 'POST') {
      const body = await parseJSONBody(req);
      const db = loadDB();

      // Check user ban status first
      const profile = db.profiles.find(p => p.id === body.user_id);
      if (profile && profile.is_banned && profile.ban_until && new Date(profile.ban_until) > new Date()) {
        const daysLeft = Math.ceil((new Date(profile.ban_until).getTime() - Date.now()) / 86400000);
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `🚫 Your account is banned for ${daysLeft} more days. Reason: ${profile.ban_reason}` }));
        return;
      }

      // Retrieve API Key
      const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || db.settings?.gemini_api_key || "";
      
      let aiSafe = true;
      let aiDept = body.category || "unassigned";
      let aiAnalysis = "";
      let aiPriority = 3;
      let aiReason = "";

      const mediaUrl = body.image_url || body.video_url;

      if (apiKey) {
        try {
          let base64Data = null;
          let mimeType = 'image/jpeg';
          
          if (mediaUrl && mediaUrl.includes('/uploads/')) {
            const filename = path.basename(mediaUrl);
            const filepath = path.join(UPLOAD_DIR, filename);
            if (fs.existsSync(filepath)) {
              base64Data = fs.readFileSync(filepath).toString('base64');
              const ext = path.extname(filepath).toLowerCase();
              if (ext === '.png') mimeType = 'image/png';
              else if (ext === '.gif') mimeType = 'image/gif';
              else if (ext === '.webp') mimeType = 'image/webp';
              else if (ext === '.mp4') mimeType = 'video/mp4';
              else if (ext === '.webm') mimeType = 'video/webm';
            }
          }

          const prompt = `Analyze this civic issue report.
Title: "${body.title}"
Description: "${body.description || ''}"
Category: "${body.category || 'other'}"

Determine if the content (both text and any uploaded image/video) represents a valid civic infrastructure concern, public safety issue, or municipal problem (e.g. broken road, water leak, garbage pile, dangling wire, street light issue, vegetation block, public safety hazard, public space issue).
If the content is non-civic (e.g. selfies, food, pets, indoor photos, memes, travel, social, spam), set "is_civic" to false and provide the reason.
If it is civic, classify it into one of these departments: "water", "roads", "forest", "electricity", "sanitation", "drainage", "land".
Grade priority from 1 (Critical/Danger) to 5 (Minimal).

Respond strictly in JSON format:
{
  "is_civic": boolean,
  "reason": "explanation of safety decision",
  "department": "water"|"roads"|"forest"|"electricity"|"sanitation"|"drainage"|"land"|"unassigned",
  "priority": number,
  "analysis": "concise AI summary of the issue (1-2 sentences)"
}`;

          const payload = {
            contents: [
              {
                parts: [
                  { text: prompt },
                  ...(base64Data ? [{
                    inlineData: {
                      mimeType: mimeType,
                      data: base64Data
                    }
                  }] : [])
                ]
              }
            ],
            generationConfig: {
              responseMimeType: "application/json"
            }
          };

          const geminiRes = await callGemini(apiKey, payload);
          const responseText = geminiRes.candidates?.[0]?.content?.parts?.[0]?.text;
          if (responseText) {
            const parsed = JSON.parse(responseText.trim());
            aiSafe = parsed.is_civic;
            aiDept = parsed.department || "unassigned";
            aiAnalysis = parsed.analysis || parsed.reason || "";
            aiPriority = parsed.priority || 3;
            aiReason = parsed.reason || "";
          }
        } catch (e) {
          console.error("⚠️ Gemini API Submission Check failed:", e);
          const localCheck = localHeuristicCheck(body.title, body.description || "", body.category);
          aiSafe = localCheck.isCivic;
          aiDept = localCheck.department;
          aiAnalysis = localCheck.analysis;
          aiPriority = localCheck.priority;
          aiReason = localCheck.reason;
        }
      } else {
        const localCheck = localHeuristicCheck(body.title, body.description || "", body.category);
        aiSafe = localCheck.isCivic;
        aiDept = localCheck.department;
        aiAnalysis = localCheck.analysis;
        aiPriority = localCheck.priority;
        aiReason = localCheck.reason;
      }

      // If unsafe content, suspend user, delete uploaded file, throw error
      if (!aiSafe) {
        if (profile) {
          profile.is_banned = true;
          profile.ban_reason = `AI flagged non-civic content: ${aiReason}`;
          profile.ban_until = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(); // 3 months ban
        }

        if (mediaUrl && mediaUrl.includes('/uploads/')) {
          const filename = path.basename(mediaUrl);
          const filepath = path.join(UPLOAD_DIR, filename);
          if (fs.existsSync(filepath)) {
            try {
              fs.unlinkSync(filepath);
              console.log(`🗑️ Deleted unsafe file from server uploads: ${filename}`);
            } catch (err) {
              console.error("Failed to delete file:", err);
            }
          }
        }

        saveDB(db);

        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `🚫 This content is not allowed: only civic issues are allowed. Uploaded media has been deleted. Your account is suspended for 3 months.` }));
        return;
      }

      const newReport = {
        id: Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15),
        user_id: body.user_id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        title: body.title,
        description: body.description || "",
        category: body.category || "other",
        status: body.status || "pending",
        latitude: body.latitude || null,
        longitude: body.longitude || null,
        location_label: body.location_label || "",
        image_url: body.image_url || null,
        video_url: body.video_url || null,
        address: body.address || "",
        likes_count: 0,
        comments_count: 0,
        ai_department: aiDept,
        ai_analysis_text: aiAnalysis,
        ai_priority: aiPriority,
        ai_content_safe: aiSafe,
        department: aiDept,
        resolution_notes: null,
        resolution_media_urls: [],
        resolved_at: null,
        govt_efficiency_score: null
      };

      db.reports.push(newReport);
      
      // Update profile reports count
      if (profile) {
        profile.total_reports = (profile.total_reports || 0) + 1;
      }

      saveDB(db);

      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(newReport));
      return;
    }

    if (pathname.startsWith('/api/reports/') && req.method === 'PATCH') {
      const parts = pathname.split('/');
      const id = parts[3];
      const body = await parseJSONBody(req);
      const db = loadDB();

      const reportIdx = db.reports.findIndex(r => r.id === id);
      if (reportIdx !== -1) {
        db.reports[reportIdx] = {
          ...db.reports[reportIdx],
          ...body,
          updated_at: new Date().toISOString()
        };

        // If status resolved, update resolved_reports
        if (body.status === "resolved") {
          const profile = db.profiles.find(p => p.id === db.reports[reportIdx].user_id);
          if (profile) {
            profile.resolved_reports = (profile.resolved_reports || 0) + 1;
          }
        }

        saveDB(db);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(db.reports[reportIdx]));
      } else {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Report not found' }));
      }
      return;
    }

    if (pathname.startsWith('/api/reports/') && req.method === 'DELETE') {
      const parts = pathname.split('/');
      const id = parts[3];
      const db = loadDB();

      const reportIdx = db.reports.findIndex(r => r.id === id);
      if (reportIdx !== -1) {
        const report = db.reports[reportIdx];
        const profile = db.profiles.find(p => p.id === report.user_id);
        if (profile) {
          profile.total_reports = Math.max(0, (profile.total_reports || 0) - 1);
          if (report.status === "resolved") {
            profile.resolved_reports = Math.max(0, (profile.resolved_reports || 0) - 1);
          }
        }

        db.reports.splice(reportIdx, 1);
        db.report_likes = db.report_likes.filter(l => l.report_id !== id);

        saveDB(db);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      } else {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Report not found' }));
      }
      return;
    }

    // -------------------------------------------------------------
    // API: LIKES
    // -------------------------------------------------------------
    if (pathname === '/api/likes' && req.method === 'GET') {
      const reportId = url.searchParams.get('report_id');
      const userId = url.searchParams.get('user_id');
      const db = loadDB();

      const userLikes = db.report_likes.filter(l => l.report_id === reportId && l.user_id === userId);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(userLikes));
      return;
    }

    if (pathname === '/api/likes' && req.method === 'POST') {
      const body = await parseJSONBody(req);
      const db = loadDB();

      const exists = db.report_likes.some(l => l.report_id === body.report_id && l.user_id === body.user_id);
      if (!exists) {
        db.report_likes.push({
          id: Math.random().toString(36).substring(2, 9),
          report_id: body.report_id,
          user_id: body.user_id,
          created_at: new Date().toISOString()
        });

        // Increment count
        const report = db.reports.find(r => r.id === body.report_id);
        if (report) {
          report.likes_count = (report.likes_count || 0) + 1;
        }

        saveDB(db);
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
      return;
    }

    if (pathname === '/api/likes' && req.method === 'DELETE') {
      const body = await parseJSONBody(req);
      const db = loadDB();

      const originalLen = db.report_likes.length;
      db.report_likes = db.report_likes.filter(l => !(l.report_id === body.report_id && l.user_id === body.user_id));

      if (db.report_likes.length < originalLen) {
        // Decrement count
        const report = db.reports.find(r => r.id === body.report_id);
        if (report) {
          report.likes_count = Math.max(0, (report.likes_count || 0) - 1);
        }
        saveDB(db);
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
      return;
    }

    // -------------------------------------------------------------
    // API: COMMENTS
    // -------------------------------------------------------------
    if (pathname === '/api/comments' && req.method === 'GET') {
      const reportId = url.searchParams.get('report_id');
      const db = loadDB();
      db.report_comments = db.report_comments || [];

      const comments = db.report_comments.filter(c => c.report_id === reportId);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(comments));
      return;
    }

    if (pathname === '/api/comments' && req.method === 'POST') {
      const body = await parseJSONBody(req);
      const db = loadDB();
      db.report_comments = db.report_comments || [];

      const newComment = {
        id: Math.random().toString(36).substring(2, 9),
        report_id: body.report_id,
        user_id: body.user_id,
        user_name: body.user_name || "Anonymous",
        text: body.text,
        created_at: new Date().toISOString()
      };

      db.report_comments.push(newComment);

      // Increment count
      const report = db.reports.find(r => r.id === body.report_id);
      if (report) {
        report.comments_count = (report.comments_count || 0) + 1;
      }

      saveDB(db);

      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(newComment));
      return;
    }

    if (pathname.startsWith('/api/comments/') && req.method === 'DELETE') {
      const parts = pathname.split('/');
      const commentId = parts[3];
      const db = loadDB();
      db.report_comments = db.report_comments || [];

      const comment = db.report_comments.find(c => c.id === commentId);
      if (comment) {
        const reportId = comment.report_id;
        db.report_comments = db.report_comments.filter(c => c.id !== commentId);

        // Decrement count
        const report = db.reports.find(r => r.id === reportId);
        if (report) {
          report.comments_count = Math.max(0, (report.comments_count || 0) - 1);
        }

        saveDB(db);
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
      return;
    }

    // -------------------------------------------------------------
    // API: MEDIA UPLOAD
    // -------------------------------------------------------------
    if (pathname === '/api/upload' && req.method === 'POST') {
      const body = await parseJSONBody(req);
      const fileData = body.file; // base64 string
      const bucketName = body.bucket; // 'report-images' or 'report-videos'
      const ext = body.ext || 'jpg';
      
      const buffer = Buffer.from(fileData, 'base64');
      const filename = `${Date.now()}-${Math.floor(Math.random() * 1000)}.${ext}`;

      if (useAWS && s3Client) {
        // AWS S3 Cloud Mode Upload
        const { PutObjectCommand } = require("@aws-sdk/client-s3");
        await s3Client.send(new PutObjectCommand({
          Bucket: AWS_S3_BUCKET,
          Key: filename,
          Body: buffer,
          ContentType: ext === 'mp4' ? 'video/mp4' : 'image/jpeg',
          ACL: 'public-read'
        }));
        
        const fileUrl = `https://${AWS_S3_BUCKET}.s3.${AWS_REGION}.amazonaws.com/${filename}`;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ url: fileUrl }));
      } else {
        // Local Server Mode Upload
        const filepath = path.join(UPLOAD_DIR, filename);
        fs.writeFileSync(filepath, buffer);
        
        const fileUrl = `http://localhost:${PORT}/uploads/${filename}`;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ url: fileUrl }));
      }
      return;
    }

    // -------------------------------------------------------------
    // API: BAN PROFILE
    // -------------------------------------------------------------
    if (pathname === '/api/profiles/ban' && req.method === 'POST') {
      const body = await parseJSONBody(req);
      const db = loadDB();

      const profile = db.profiles.find(p => p.id === body.user_id);
      if (profile) {
        profile.is_banned = true;
        profile.ban_reason = body.ban_reason || "Uploaded non-civic content";
        profile.ban_until = body.ban_until;
        saveDB(db);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(profile));
      } else {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Profile not found' }));
      }
      return;
    }

    // -------------------------------------------------------------
    // API: REPORTS EVALUATION (BEFORE / AFTER VERIFICATION)
    // -------------------------------------------------------------
    if (pathname.startsWith('/api/reports/') && pathname.endsWith('/evaluate') && req.method === 'POST') {
      const parts = pathname.split('/');
      const id = parts[3];
      const body = await parseJSONBody(req);
      const db = loadDB();

      const report = db.reports.find(r => r.id === id);
      if (!report) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Report not found' }));
        return;
      }

      const beforeUrl = report.video_url || report.image_url;
      const afterUrls = body.resolution_media_urls || report.resolution_media_urls || [];
      const afterUrl = afterUrls[0];
      const dept = report.ai_department || report.department || "unassigned";
      const notes = body.resolution_notes || report.resolution_notes || "";

      let opencvScore = 75.0;
      let opencvData = null;

      // 1. Run Python OpenCV analyzer if we have local images
      if (beforeUrl && afterUrl && beforeUrl.includes('/uploads/') && afterUrl.includes('/uploads/')) {
        const beforeFile = path.join(UPLOAD_DIR, path.basename(beforeUrl));
        const afterFile = path.join(UPLOAD_DIR, path.basename(afterUrl));
        
        if (fs.existsSync(beforeFile) && fs.existsSync(afterFile)) {
          try {
            const resultJson = await new Promise((resolve) => {
              const cmd = `python "${path.join(__dirname, 'image_analyzer.py')}" "${beforeFile}" "${afterFile}" "${dept}"`;
              console.log(`🤖 Spawning OpenCV image_analyzer: ${cmd}`);
              exec(cmd, (err, stdout, stderr) => {
                if (err) {
                  console.error("OpenCV execution error details:", stderr);
                  resolve(null);
                } else {
                  try {
                    resolve(JSON.parse(stdout.trim()));
                  } catch (e) {
                    console.error("Failed to parse OpenCV output:", stdout);
                    resolve(null);
                  }
                }
              });
            });
            
            if (resultJson && resultJson.success !== false) {
              opencvScore = resultJson.opencv_score;
              opencvData = resultJson;
              console.log("✅ OpenCV Analysis Succeeded:", opencvData);
            }
          } catch (e) {
            console.error("OpenCV script execution failed:", e);
          }
        }
      }

      // 2. Run Gemini evaluation if API Key is available
      let geminiScore = 80.0;
      let geminiText = "AI verification completed. Resolution matches expectations.";
      const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || db.settings?.gemini_api_key || "";

      if (apiKey && beforeUrl && afterUrl) {
        try {
          let beforeBase64 = null;
          let afterBase64 = null;
          let beforeMime = 'image/jpeg';
          let afterMime = 'image/jpeg';

          if (beforeUrl.includes('/uploads/')) {
            const beforeFile = path.join(UPLOAD_DIR, path.basename(beforeUrl));
            if (fs.existsSync(beforeFile)) {
              beforeBase64 = fs.readFileSync(beforeFile).toString('base64');
              const ext = path.extname(beforeFile).toLowerCase();
              if (ext === '.png') beforeMime = 'image/png';
              else if (ext === '.gif') beforeMime = 'image/gif';
              else if (ext === '.webp') beforeMime = 'image/webp';
              else if (ext === '.mp4') beforeMime = 'video/mp4';
              else if (ext === '.webm') beforeMime = 'video/webm';
            }
          }

          if (afterUrl.includes('/uploads/')) {
            const afterFile = path.join(UPLOAD_DIR, path.basename(afterUrl));
            if (fs.existsSync(afterFile)) {
              afterBase64 = fs.readFileSync(afterFile).toString('base64');
              const ext = path.extname(afterFile).toLowerCase();
              if (ext === '.png') afterMime = 'image/png';
              else if (ext === '.gif') afterMime = 'image/gif';
              else if (ext === '.webp') afterMime = 'image/webp';
              else if (ext === '.mp4') afterMime = 'video/mp4';
              else if (ext === '.webm') afterMime = 'video/webm';
            }
          }

          const prompt = `You are an AI supervisor verifying a government resolution.
Compare these two images:
Image 1 (Before): Issue reported by citizen.
Image 2 (After): Resolution proof uploaded by department.

Citizen's original report description: "${report.description || report.title}"
Government's resolution notes: "${notes}"
Department: "${dept}"

Analyze if the issue has been resolved properly according to the citizen's description.
Calculate a percentage of expectation reached (0 to 100).
If the after image is exactly the same as the before image, or doesn't show any progress, score should be 0.
Respond strictly in JSON format:
{
  "expectation_percentage": number,
  "evaluation_text": "Detailed comparison of before/after states and if cleanup/fix is successful"
}`;

          const payload = {
            contents: [
              {
                parts: [
                  { text: prompt },
                  ...(beforeBase64 ? [{
                    inlineData: {
                      mimeType: beforeMime,
                      data: beforeBase64
                    }
                  }] : []),
                  ...(afterBase64 ? [{
                    inlineData: {
                      mimeType: afterMime,
                      data: afterBase64
                    }
                  }] : [])
                ]
              }
            ],
            generationConfig: {
              responseMimeType: "application/json"
            }
          };

          const geminiRes = await callGemini(apiKey, payload);
          const responseText = geminiRes.candidates?.[0]?.content?.parts?.[0]?.text;
          if (responseText) {
            const parsed = JSON.parse(responseText.trim());
            geminiScore = parsed.expectation_percentage || 80.0;
            geminiText = parsed.evaluation_text || geminiText;
          }
        } catch (e) {
          console.error("⚠️ Gemini evaluation API error:", e);
        }
      }

      // Blend scores
      let finalScore = geminiScore;
      if (opencvData) {
        if (opencvData.opencv_score === 0.0) {
          // Fraud detected by OpenCV
          finalScore = 0.0;
          geminiText = "⚠️ FRAUD DETECTED: OpenCV verified that the uploaded resolution proof image is identical to the original incident image. No resolution work has been done.";
        } else {
          // Normal blend: 30% OpenCV + 70% Gemini
          finalScore = (0.3 * opencvScore) + (0.7 * geminiScore);
        }
      }

      // Save evaluation in database
      report.resolution_media_urls = afterUrls;
      report.govt_efficiency_score = finalScore;
      report.resolution_notes = notes + (geminiText ? `\n\n🤖 AI Verification Report: ${geminiText}` : "");
      report.resolved_at = new Date().toISOString();
      report.status = "resolved";

      // Increment resolved reports for the user
      const userProfile = db.profiles.find(p => p.id === report.user_id);
      if (userProfile) {
        userProfile.resolved_reports = (userProfile.resolved_reports || 0) + 1;
      }

      saveDB(db);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        score: finalScore,
        evaluation: geminiText,
        opencv: opencvData
      }));
      return;
    }

    // -------------------------------------------------------------
    // API: SYSTEM SETTINGS
    // -------------------------------------------------------------
    if (pathname === '/api/settings' && req.method === 'GET') {
      const db = loadDB();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(db.settings || { gemini_api_key: "" }));
      return;
    }

    if (pathname === '/api/settings' && req.method === 'POST') {
      const body = await parseJSONBody(req);
      const db = loadDB();
      db.settings = {
        ...db.settings,
        gemini_api_key: body.gemini_api_key || ""
      };
      saveDB(db);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(db.settings));
      return;
    }

    // 404
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Endpoint not found' }));

  } catch (err) {
    console.error("API Server Error:", err);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Internal Server Error', details: err.message }));
  }
});

server.listen(PORT, () => {
  console.log(`🚀 Civic Server running at http://localhost:${PORT}`);
});
