// AWS Integration Client for CivicPulse
// Handles Authentication (Cognito Simulation), Database (DynamoDB), and Storage (S3)
// Communicates with the local server gateway (http://localhost:5000/api) which handles cloud/local modes.

const API_URL = "http://localhost:5000/api";

const getLocalDB = () => {
  const defaultDB = {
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
    report_likes: [],
    report_comments: []
  };
  try {
    const data = localStorage.getItem('civic_local_db');
    if (data) return JSON.parse(data);
  } catch (e) {}
  return defaultDB;
};

const saveLocalDB = (db: any) => {
  try {
    localStorage.setItem('civic_local_db', JSON.stringify(db));
  } catch (e) {}
};

function localHeuristicCheck(title: string, description: string, category: string) {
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
    analysis: `AI Analysis (Offline Fallback): Automatically classified under ${dept}.`
  };
}

export const aws = {
  auth: {
    async getUser() {
      const email = localStorage.getItem('civic_email');
      if (!email) return { user: null, error: null };
      
      const user = {
        id: email,
        email: email,
        user_metadata: {
          display_name: localStorage.getItem('civic_name') || email.split('@')[0]
        }
      };
      return { user, error: null };
    },

    async signIn(email: string, password?: string) {
      try {
        const res = await fetch(`${API_URL}/auth/signin`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        localStorage.setItem('civic_logged_in', 'true');
        localStorage.setItem('civic_email', email);
        localStorage.setItem('civic_user_id', email);
        localStorage.setItem('civic_name', data.user.display_name);

        return { user: data.user, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          console.warn("Backend server offline. Falling back to local database simulation.");
          const db = getLocalDB();
          let profile = db.profiles.find((p: any) => p.id === email);
          if (!profile) {
            profile = {
              id: email,
              display_name: email.split('@')[0],
              avatar_url: `https://api.dicebear.com/7.x/bottts/svg?seed=${email}`,
              created_at: new Date().toISOString(),
              area: "Central Zone",
              is_banned: false,
              ban_reason: null,
              ban_until: null,
              total_reports: 0,
              resolved_reports: 0,
              bio: "Joined CivicPulse (Offline Mode)"
            };
            db.profiles.push(profile);
            saveLocalDB(db);
          }
          localStorage.setItem('civic_logged_in', 'true');
          localStorage.setItem('civic_email', email);
          localStorage.setItem('civic_user_id', email);
          localStorage.setItem('civic_name', profile.display_name);
          return { user: profile, error: null };
        }
        return { user: null, error: e as Error };
      }
    },

    async signUp(email: string, password?: string, displayName?: string) {
      try {
        const res = await fetch(`${API_URL}/auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email,
            password,
            display_name: displayName
          })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        return { user: data.user, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          console.warn("Backend server offline. Falling back to local database simulation.");
          const db = getLocalDB();
          const existing = db.profiles.find((p: any) => p.id === email);
          if (existing) {
            return { user: null, error: new Error('User already exists') };
          }
          const newProfile = {
            id: email,
            display_name: displayName || email.split('@')[0],
            avatar_url: `https://api.dicebear.com/7.x/bottts/svg?seed=${email}`,
            created_at: new Date().toISOString(),
            area: "Central Zone",
            is_banned: false,
            ban_reason: null,
            ban_until: null,
            total_reports: 0,
            resolved_reports: 0,
            bio: "Joined CivicPulse (Offline Mode)"
          };
          db.profiles.push(newProfile);
          saveLocalDB(db);
          return { user: newProfile, error: null };
        }
        return { user: null, error: e as Error };
      }
    },

    async signOut() {
      localStorage.removeItem('civic_logged_in');
      localStorage.removeItem('civic_email');
      localStorage.removeItem('civic_user_id');
      localStorage.removeItem('civic_name');
      return { error: null };
    }
  },

  db: {
    async getReports(userId?: string) {
      try {
        let url = `${API_URL}/reports`;
        if (userId) {
          url += `?user_id=${encodeURIComponent(userId)}`;
        }
        const res = await fetch(url);
        if (!res.ok) throw new Error("Failed to fetch reports");
        const data = await res.json();
        return { data, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          const db = getLocalDB();
          let reports = db.reports;
          if (userId) {
            reports = reports.filter((r: any) => r.user_id === userId);
          }
          const reportsWithProfiles = reports.map((report: any) => {
            const profile = db.profiles.find((p: any) => p.id === report.user_id) || {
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
          return { data: reportsWithProfiles, error: null };
        }
        return { data: null, error: e as Error };
      }
    },

    async getProfile(userId: string) {
      try {
        const res = await fetch(`${API_URL}/profiles/${encodeURIComponent(userId)}`);
        if (!res.ok) throw new Error("Profile not found");
        const data = await res.json();
        return { data, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          const db = getLocalDB();
          const profile = db.profiles.find((p: any) => p.id === userId);
          if (profile) {
            return { data: profile, error: null };
          }
          return { data: null, error: new Error("Profile not found") };
        }
        return { data: null, error: e as Error };
      }
    },

    async createReport(reportData: any) {
      try {
        const res = await fetch(`${API_URL}/reports`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(reportData)
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to create report");
        }
        return { data, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          const db = getLocalDB();
          const profile = db.profiles.find((p: any) => p.id === reportData.user_id);
          if (profile && profile.is_banned && profile.ban_until && new Date(profile.ban_until) > new Date()) {
            const daysLeft = Math.ceil((new Date(profile.ban_until).getTime() - Date.now()) / 86400000);
            return { data: null, error: new Error(`🚫 Your account is banned for ${daysLeft} more days. Reason: ${profile.ban_reason}`) };
          }
          
          const localCheck = localHeuristicCheck(reportData.title, reportData.description || "", reportData.category);
          if (!localCheck.isCivic) {
            if (profile) {
              profile.is_banned = true;
              profile.ban_reason = `AI flagged non-civic content: ${localCheck.reason}`;
              profile.ban_until = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
              saveLocalDB(db);
            }
            return { data: null, error: new Error(`🚫 This content is not allowed: only civic issues are allowed. Your account is suspended for 3 months.`) };
          }

          const newReport = {
            id: Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15),
            user_id: reportData.user_id,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            title: reportData.title,
            description: reportData.description || "",
            category: reportData.category || "other",
            status: reportData.status || "pending",
            latitude: reportData.latitude || null,
            longitude: reportData.longitude || null,
            location_label: reportData.location_label || "",
            image_url: reportData.image_url || null,
            video_url: reportData.video_url || null,
            address: reportData.address || "",
            likes_count: 0,
            comments_count: 0,
            ai_department: localCheck.department,
            ai_analysis_text: localCheck.analysis,
            ai_priority: localCheck.priority,
            ai_content_safe: localCheck.isCivic,
            department: localCheck.department,
            resolution_notes: null,
            resolution_media_urls: [],
            resolved_at: null,
            govt_efficiency_score: null
          };

          db.reports.push(newReport);
          if (profile) {
            profile.total_reports = (profile.total_reports || 0) + 1;
          }
          saveLocalDB(db);
          return { data: newReport, error: null };
        }
        return { data: null, error: e as Error };
      }
    },

    async updateReport(reportId: string, updateData: any) {
      try {
        const res = await fetch(`${API_URL}/reports/${reportId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updateData)
        });
        if (!res.ok) throw new Error("Failed to update report");
        const data = await res.json();
        return { data, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          const db = getLocalDB();
          const idx = db.reports.findIndex((r: any) => r.id === reportId);
          if (idx !== -1) {
            db.reports[idx] = {
              ...db.reports[idx],
              ...updateData,
              updated_at: new Date().toISOString()
            };
            if (updateData.status === "resolved") {
              db.reports[idx].resolved_at = new Date().toISOString();
              db.reports[idx].resolution_sent_at = new Date().toISOString();
              const profile = db.profiles.find((p: any) => p.id === db.reports[idx].user_id);
              if (profile) {
                profile.resolved_reports = (profile.resolved_reports || 0) + 1;
              }
            }
            saveLocalDB(db);
            return { data: db.reports[idx], error: null };
          }
          return { data: null, error: new Error("Report not found") };
        }
        return { data: null, error: e as Error };
      }
    },

    async deleteReport(reportId: string) {
      try {
        const res = await fetch(`${API_URL}/reports/${reportId}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' }
        });
        if (!res.ok) throw new Error("Failed to delete report");
        const data = await res.json();
        return { data, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          const db = getLocalDB();
          const idx = db.reports.findIndex((r: any) => r.id === reportId);
          if (idx !== -1) {
            const report = db.reports[idx];
            const profile = db.profiles.find((p: any) => p.id === report.user_id);
            if (profile) {
              profile.total_reports = Math.max(0, (profile.total_reports || 0) - 1);
              if (report.status === "resolved") {
                profile.resolved_reports = Math.max(0, (profile.resolved_reports || 0) - 1);
              }
            }
            db.reports.splice(idx, 1);
            db.report_likes = db.report_likes.filter((l: any) => l.report_id !== reportId);
            saveLocalDB(db);
            return { data: { success: true }, error: null };
          }
          return { data: null, error: new Error("Report not found") };
        }
        return { data: null, error: e as Error };
      }
    },

    async getLikedReports(userId: string) {
      try {
        // We fetch likes for this user
        const res = await fetch(`${API_URL}/reports`);
        if (!res.ok) throw new Error("Failed to load likes");
        const reports = await res.json();
        
        // Fetch specific user likes if needed, or query likes endpoint
        const likesRes = await fetch(`${API_URL}/likes?user_id=${encodeURIComponent(userId)}`);
        const likes = await likesRes.json();
        return { data: likes.map((l: any) => l.report_id), error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          const db = getLocalDB();
          const likes = db.report_likes.filter((l: any) => l.user_id === userId);
          return { data: likes.map((l: any) => l.report_id), error: null };
        }
        return { data: [], error: e as Error };
      }
    },

    async toggleLike(reportId: string, userId: string, isLiked: boolean) {
      try {
        const res = await fetch(`${API_URL}/likes`, {
          method: isLiked ? 'DELETE' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ report_id: reportId, user_id: userId })
        });
        if (!res.ok) throw new Error("Like operation failed");
        return { success: true, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          const db = getLocalDB();
          if (isLiked) {
            db.report_likes = db.report_likes.filter((l: any) => !(l.report_id === reportId && l.user_id === userId));
            const report = db.reports.find((r: any) => r.id === reportId);
            if (report) {
              report.likes_count = Math.max(0, (report.likes_count || 0) - 1);
            }
          } else {
            const exists = db.report_likes.some((l: any) => l.report_id === reportId && l.user_id === userId);
            if (!exists) {
              db.report_likes.push({
                id: Math.random().toString(36).substring(2, 9),
                report_id: reportId,
                user_id: userId,
                created_at: new Date().toISOString()
              });
              const report = db.reports.find((r: any) => r.id === reportId);
              if (report) {
                report.likes_count = (report.likes_count || 0) + 1;
              }
            }
          }
          saveLocalDB(db);
          return { success: true, error: null };
        }
        return { success: false, error: e as Error };
      }
    },

    async banUser(userId: string, banUntil: string, reason: string) {
      try {
        const res = await fetch(`${API_URL}/profiles/ban`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: userId, ban_until: banUntil, ban_reason: reason })
        });
        if (!res.ok) throw new Error("Failed to ban user");
        const data = await res.json();
        return { data, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          const db = getLocalDB();
          const profile = db.profiles.find((p: any) => p.id === userId);
          if (profile) {
            profile.is_banned = true;
            profile.ban_reason = reason;
            profile.ban_until = banUntil;
            saveLocalDB(db);
            return { data: profile, error: null };
          }
          return { data: null, error: new Error("Profile not found") };
        }
        return { data: null, error: e as Error };
      }
    },

    async getComments(reportId: string) {
      try {
        const res = await fetch(`${API_URL}/comments?report_id=${encodeURIComponent(reportId)}`);
        if (!res.ok) throw new Error("Failed to load comments");
        const data = await res.json();
        return { data, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          const db = getLocalDB();
          const comments = db.report_comments.filter((c: any) => c.report_id === reportId);
          return { data: comments, error: null };
        }
        return { data: null, error: e as Error };
      }
    },

    async createComment(reportId: string, userId: string, userName: string, text: string) {
      try {
        const res = await fetch(`${API_URL}/comments`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ report_id: reportId, user_id: userId, user_name: userName, text })
        });
        if (!res.ok) throw new Error("Failed to post comment");
        const data = await res.json();
        return { data, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          const db = getLocalDB();
          const newComment = {
            id: Math.random().toString(36).substring(2, 9),
            report_id: reportId,
            user_id: userId,
            user_name: userName || "Anonymous",
            text: text,
            created_at: new Date().toISOString()
          };
          db.report_comments.push(newComment);
          const report = db.reports.find((r: any) => r.id === reportId);
          if (report) {
            report.comments_count = (report.comments_count || 0) + 1;
          }
          saveLocalDB(db);
          return { data: newComment, error: null };
        }
        return { data: null, error: e as Error };
      }
    },

    async deleteComment(commentId: string) {
      try {
        const res = await fetch(`${API_URL}/comments/${encodeURIComponent(commentId)}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' }
        });
        if (!res.ok) throw new Error("Failed to delete comment");
        const data = await res.json();
        return { data, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          const db = getLocalDB();
          const idx = db.report_comments.findIndex((c: any) => c.id === commentId);
          if (idx !== -1) {
            const comment = db.report_comments[idx];
            const reportId = comment.report_id;
            db.report_comments.splice(idx, 1);
            const report = db.reports.find((r: any) => r.id === reportId);
            if (report) {
              report.comments_count = Math.max(0, (report.comments_count || 0) - 1);
            }
            saveLocalDB(db);
            return { data: { success: true }, error: null };
          }
          return { data: null, error: new Error("Comment not found") };
        }
        return { data: null, error: e as Error };
      }
    }
  },

  storage: {
    async uploadFile(bucket: 'report-images' | 'report-videos', file: File) {
      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = reader.result as string;
            resolve(result.split(',')[1]);
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

        const ext = file.name.split('.').pop() || 'jpg';

        const res = await fetch(`${API_URL}/upload`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            file: base64,
            bucket: bucket,
            ext: ext
          })
        });

        if (!res.ok) throw new Error("Upload failed");
        const data = await res.json();
        return { url: data.url, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          const url = URL.createObjectURL(file);
          return { url, error: null };
        }
        return { url: null, error: e as Error };
      }
    }
  }
};
