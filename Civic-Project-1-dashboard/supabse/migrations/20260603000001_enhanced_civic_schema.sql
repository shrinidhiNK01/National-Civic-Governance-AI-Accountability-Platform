-- ============================================================
-- CivicPulse Enhanced Schema Migration
-- ============================================================

-- 1. Enhanced reports table
ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS video_url TEXT,
  ADD COLUMN IF NOT EXISTS ai_category TEXT,
  ADD COLUMN IF NOT EXISTS ai_department TEXT DEFAULT 'unassigned',
  ADD COLUMN IF NOT EXISTS ai_priority INTEGER DEFAULT 3,
  ADD COLUMN IF NOT EXISTS ai_analysis_text TEXT,
  ADD COLUMN IF NOT EXISTS ai_content_safe BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS resolution_notes TEXT,
  ADD COLUMN IF NOT EXISTS resolution_media_urls TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS resolution_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS govt_efficiency_score NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS department TEXT DEFAULT 'unassigned',
  ADD COLUMN IF NOT EXISTS media_url TEXT,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS location_label TEXT,
  ADD COLUMN IF NOT EXISTS likes_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS comments_count INTEGER DEFAULT 0;

-- 2. Enhanced profiles table
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS area TEXT,
  ADD COLUMN IF NOT EXISTS is_banned BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS ban_reason TEXT,
  ADD COLUMN IF NOT EXISTS ban_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS total_reports INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS resolved_reports INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bio TEXT;

-- 3. Government efficiency tracking
CREATE TABLE IF NOT EXISTS govt_efficiency (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID REFERENCES reports(id) ON DELETE CASCADE,
  department TEXT NOT NULL,
  efficiency_score NUMERIC(5,2) NOT NULL,
  evaluated_at TIMESTAMPTZ DEFAULT NOW(),
  ai_feedback TEXT
);

-- 4. Likes table
CREATE TABLE IF NOT EXISTS report_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID REFERENCES reports(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(report_id, user_id)
);

-- 5. Comments table
CREATE TABLE IF NOT EXISTS report_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID REFERENCES reports(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. RLS Policies for new tables
ALTER TABLE govt_efficiency ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_comments ENABLE ROW LEVEL SECURITY;

-- Govt efficiency: readable by all authenticated
CREATE POLICY "Anyone can view efficiency scores"
  ON govt_efficiency FOR SELECT TO authenticated USING (true);

-- Likes: anyone can see, only owner can insert/delete
CREATE POLICY "Anyone can view likes"
  ON report_likes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can like"
  ON report_likes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can unlike"
  ON report_likes FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Comments: anyone can see, only owner can insert
CREATE POLICY "Anyone can view comments"
  ON report_comments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can comment"
  ON report_comments FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- 7. Storage buckets for media
INSERT INTO storage.buckets (id, name, public)
VALUES ('report-videos', 'report-videos', false)
ON CONFLICT DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('report-images', 'report-images', false)
ON CONFLICT DO NOTHING;

CREATE POLICY "Authenticated can view report videos"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'report-videos');

CREATE POLICY "Users can upload videos to their own folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'report-videos' AND (storage.foldername(name))[1] = auth.uid()::text);
