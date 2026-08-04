// A Supabase-compatible client that routes all calls to our local node server
// or your AWS API Gateway / Lambda under the hood.
// This completely bypasses Supabase RLS and caching issues!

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

class MockStorageBucket {
  bucketName: string;
  constructor(bucketName: string) {
    this.bucketName = bucketName;
  }

  async upload(filePath: string, file: File) {
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          resolve(result.split(',')[1]); // remove prefix
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const ext = file.name.split('.').pop() || 'jpg';

      const res = await fetch(`http://localhost:5000/api/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          file: base64,
          bucket: this.bucketName,
          ext: ext
        })
      });

      if (!res.ok) throw new Error("Upload failed on local server");
      const data = await res.json();
      return { data: { path: data.url }, error: null };
    } catch (e) {
      const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
      if (isNetworkError) {
        const url = URL.createObjectURL(file);
        return { data: { path: url }, error: null };
      }
      return { data: null, error: e as Error };
    }
  }
}

class MockQueryBuilder {
  table: string;
  filters: Record<string, any> = {};
  orderByCol: string | null = null;
  orderAsc: boolean = true;
  isSingle: boolean = false;
  payload: any = null;
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET';

  constructor(table: string) {
    this.table = table;
  }

  select(columns?: string) {
    this.method = 'GET';
    return this;
  }

  insert(data: any) {
    this.method = 'POST';
    this.payload = data;
    return this;
  }

  update(data: any) {
    this.method = 'PATCH';
    this.payload = data;
    return this;
  }

  delete() {
    this.method = 'DELETE';
    return this;
  }

  eq(column: string, value: any) {
    this.filters[column] = value;
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.orderByCol = column;
    this.orderAsc = options?.ascending ?? true;
    return this;
  }

  single() {
    this.isSingle = true;
    return this;
  }

  limit(n: number) {
    return this;
  }

  // Support increment_likes and decrement_likes RPC
  rpc(fnName: string, args: any) {
    return {
      then: async (resolve: any) => {
        try {
          const res = await fetch(`${API_URL}/likes`, {
            method: fnName === 'increment_likes' ? 'POST' : 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              report_id: args.row_id,
              user_id: localStorage.getItem('civic_user_id') || 'mock-user-id-1'
            })
          });
          const data = await res.json();
          resolve({ data, error: null });
        } catch (e) {
          const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
          if (isNetworkError) {
            const db = getLocalDB();
            const reportId = args.row_id;
            const userId = localStorage.getItem('civic_user_id') || 'mock-user-id-1';
            
            if (fnName === 'decrement_likes') {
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
            resolve({ data: { success: true }, error: null });
            return;
          }
          resolve({ data: null, error: e });
        }
      }
    };
  }

  // To support thenable await syntax
  async then(resolve: (value: any) => void) {
    try {
      let url = `${API_URL}/${this.table}`;
      
      // Specialize likes queries
      if (this.table === 'report_likes') {
        url = `${API_URL}/likes`;
      }

      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(this.filters)) {
        params.append(k, v);
      }
      if (params.toString()) {
        url += `?${params.toString()}`;
      }

      let fetchUrl = url;
      let options: RequestInit = {
        method: this.method,
        headers: { 'Content-Type': 'application/json' }
      };

      if (this.method === 'POST') {
        options.body = JSON.stringify(this.payload);
      } else if (this.method === 'PATCH') {
        // Find ID to append to URL
        const id = this.filters['id'];
        fetchUrl = `${API_URL}/${this.table}/${id}`;
        options.body = JSON.stringify(this.payload);
      } else if (this.method === 'DELETE' && this.table === 'report_likes') {
        // Special DELETE payload for likes
        options.body = JSON.stringify(this.payload || {
          report_id: this.filters['report_id'],
          user_id: this.filters['user_id']
        });
      }

      const res = await fetch(fetchUrl, options);
      if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);
      let data = await res.json();

      if (this.isSingle && Array.isArray(data)) {
        data = data[0] || null;
      }

      resolve({ data, error: null });
    } catch (e) {
      const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
      if (isNetworkError) {
        console.warn(`[Supabase Mock Client] Server offline. Accessing local database table: ${this.table}`);
        const db = getLocalDB();
        
        let data: any = null;
        if (this.method === 'GET') {
          if (this.table === 'profiles') {
            const id = this.filters['id'];
            if (id) {
              data = db.profiles.find((p: any) => p.id === id) || null;
            } else {
              data = db.profiles;
            }
          } else if (this.table === 'reports') {
            const userId = this.filters['user_id'];
            let reports = db.reports;
            if (userId) {
              reports = reports.filter((r: any) => r.user_id === userId);
            }
            data = reports.map((report: any) => {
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
          } else if (this.table === 'report_likes' || this.table === 'likes') {
            const reportId = this.filters['report_id'];
            const userId = this.filters['user_id'];
            data = db.report_likes;
            if (reportId) {
              data = data.filter((l: any) => l.report_id === reportId);
            }
            if (userId) {
              data = data.filter((l: any) => l.user_id === userId);
            }
          } else if (this.table === 'report_comments' || this.table === 'comments') {
            const reportId = this.filters['report_id'];
            data = db.report_comments || [];
            if (reportId) {
              data = data.filter((c: any) => c.report_id === reportId);
            }
          } else {
            data = [];
          }
        } else if (this.method === 'POST') {
          if (this.table === 'reports') {
            const localCheck = localHeuristicCheck(this.payload.title, this.payload.description || "", this.payload.category);
            if (!localCheck.isCivic) {
              const profile = db.profiles.find((p: any) => p.id === this.payload.user_id);
              if (profile) {
                profile.is_banned = true;
                profile.ban_reason = `AI flagged non-civic content: ${localCheck.reason}`;
                profile.ban_until = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
                saveLocalDB(db);
              }
              resolve({ data: null, error: new Error(`🚫 This content is not allowed: only civic issues are allowed. Your account is suspended for 3 months.`) });
              return;
            }
            data = {
              id: Math.random().toString(36).substring(2, 15),
              user_id: this.payload.user_id,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              title: this.payload.title,
              description: this.payload.description || "",
              category: this.payload.category || "other",
              status: this.payload.status || "pending",
              latitude: this.payload.latitude || null,
              longitude: this.payload.longitude || null,
              location_label: this.payload.location_label || "",
              image_url: this.payload.image_url || null,
              video_url: this.payload.video_url || null,
              address: this.payload.address || "",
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
            db.reports.push(data);
            const profile = db.profiles.find((p: any) => p.id === this.payload.user_id);
            if (profile) {
              profile.total_reports = (profile.total_reports || 0) + 1;
            }
            saveLocalDB(db);
          } else if (this.table === 'report_likes' || this.table === 'likes') {
            const exists = db.report_likes.some((l: any) => l.report_id === this.payload.report_id && l.user_id === this.payload.user_id);
            if (!exists) {
              data = {
                id: Math.random().toString(36).substring(2, 9),
                report_id: this.payload.report_id,
                user_id: this.payload.user_id,
                created_at: new Date().toISOString()
              };
              db.report_likes.push(data);
              const report = db.reports.find((r: any) => r.id === this.payload.report_id);
              if (report) {
                report.likes_count = (report.likes_count || 0) + 1;
              }
              saveLocalDB(db);
            }
          } else if (this.table === 'report_comments' || this.table === 'comments') {
            data = {
              id: Math.random().toString(36).substring(2, 9),
              report_id: this.payload.report_id,
              user_id: this.payload.user_id,
              user_name: this.payload.user_name || "Anonymous",
              text: this.payload.text,
              created_at: new Date().toISOString()
            };
            db.report_comments.push(data);
            const report = db.reports.find((r: any) => r.id === this.payload.report_id);
            if (report) {
              report.comments_count = (report.comments_count || 0) + 1;
            }
            saveLocalDB(db);
          }
        } else if (this.method === 'PATCH') {
          const id = this.filters['id'] || this.payload?.id;
          const idx = db[this.table]?.findIndex((item: any) => item.id === id);
          if (idx !== -1 && idx !== undefined) {
            db[this.table][idx] = {
              ...db[this.table][idx],
              ...this.payload,
              updated_at: new Date().toISOString()
            };
            data = db[this.table][idx];
            saveLocalDB(db);
          }
        } else if (this.method === 'DELETE') {
          if (this.table === 'report_likes' || this.table === 'likes') {
            const reportId = this.filters['report_id'] || this.payload?.report_id;
            const userId = this.filters['user_id'] || this.payload?.user_id;
            db.report_likes = db.report_likes.filter((l: any) => !(l.report_id === reportId && l.user_id === userId));
            const report = db.reports.find((r: any) => r.id === reportId);
            if (report) {
              report.likes_count = Math.max(0, (report.likes_count || 0) - 1);
            }
            saveLocalDB(db);
            data = { success: true };
          } else {
            const id = this.filters['id'];
            const idx = db[this.table]?.findIndex((item: any) => item.id === id);
            if (idx !== -1 && idx !== undefined) {
              db[this.table].splice(idx, 1);
              saveLocalDB(db);
              data = { success: true };
            }
          }
        }

        if (this.isSingle && Array.isArray(data)) {
          data = data[0] || null;
        }
        resolve({ data, error: null });
        return;
      }
      resolve({ data: null, error: e as Error });
    }
  }
}

export class MockSupabaseClient {
  auth = {
    getUser: async () => {
      const email = localStorage.getItem('civic_email') || 'admin@civic.gov';
      const user = {
        id: email,
        email: email,
        user_metadata: {
          display_name: localStorage.getItem('civic_name') || 'Citizen Admin'
        }
      };
      return { data: { user: localStorage.getItem('civic_logged_in') ? user : null }, error: null };
    },
    getSession: async () => {
      const email = localStorage.getItem('civic_email');
      const session = email ? { user: { id: email, email } } : null;
      return { data: { session }, error: null };
    },
    signInWithPassword: async ({ email, password }: any) => {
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

        return { data: { user: data.user }, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          console.warn("Backend offline. Falling back to client-side auth simulation.");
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
          return { data: { user: profile }, error: null };
        }
        return { data: null, error: e as Error };
      }
    },
    signUp: async ({ email, password, options }: any) => {
      try {
        const res = await fetch(`${API_URL}/auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email,
            password,
            display_name: options?.data?.display_name
          })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        return { data: { user: data.user }, error: null };
      } catch (e) {
        const isNetworkError = e instanceof TypeError || (e as Error).message?.includes('fetch');
        if (isNetworkError) {
          console.warn("Backend offline. Falling back to client-side auth simulation.");
          const db = getLocalDB();
          const existing = db.profiles.find((p: any) => p.id === email);
          if (existing) {
            return { data: null, error: new Error('User already exists') };
          }
          const newProfile = {
            id: email,
            display_name: options?.data?.display_name || email.split('@')[0],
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
          return { data: { user: newProfile }, error: null };
        }
        return { data: null, error: e as Error };
      }
    },
    signOut: async () => {
      localStorage.removeItem('civic_logged_in');
      localStorage.removeItem('civic_email');
      localStorage.removeItem('civic_user_id');
      localStorage.removeItem('civic_name');
      return { error: null };
    },
    onAuthStateChange: (callback: any) => {
      // Simulate instantly
      const email = localStorage.getItem('civic_email');
      const session = email ? { user: { id: email, email } } : null;
      callback(email ? 'SIGNED_IN' : 'SIGNED_OUT', session);
      return { data: { subscription: { unsubscribe: () => {} } } };
    }
  };

  storage = {
    from: (bucketName: string) => new MockStorageBucket(bucketName)
  };

  from(table: string) {
    return new MockQueryBuilder(table);
  }

  // Support custom RPC calls directly on client
  rpc(fnName: string, args: any) {
    const qb = new MockQueryBuilder('');
    return qb.rpc(fnName, args);
  }
}
