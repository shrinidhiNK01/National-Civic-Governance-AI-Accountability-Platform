-- Run this entire script in the Supabase SQL Editor.
-- It is designed to be bulletproof by executing each column addition separately.

-- 1. Create Enums safely
DO $$ BEGIN CREATE TYPE public.report_category AS ENUM ('pothole', 'streetlight', 'garbage', 'graffiti', 'water', 'tree', 'other', 'trash', 'water_leak', 'noise'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE public.report_status AS ENUM ('pending', 'in_progress', 'resolved', 'rejected'); EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 2. Create base tables if they do not exist
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    display_name TEXT,
    avatar_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.reports (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    category public.report_category,
    status public.report_status DEFAULT 'pending',
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    location_label TEXT,
    image_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Safely add every AI tracking column one by one to avoid transaction rollbacks
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS video_url TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS media_url TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS likes_count INTEGER DEFAULT 0;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS comments_count INTEGER DEFAULT 0;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS resolution_media_urls JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS resolution_notes TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS resolution_sent_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS govt_efficiency_score INTEGER;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS ai_department TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS ai_analysis_text TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS ai_priority INTEGER;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS ai_content_safe BOOLEAN DEFAULT true;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS department TEXT;

-- 4. Safely add profile tracking columns one by one
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS area TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_banned BOOLEAN DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ban_reason TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ban_until TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS total_reports INTEGER DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS resolved_reports INTEGER DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio TEXT;

-- 5. Create likes table safely
CREATE TABLE IF NOT EXISTS public.report_likes (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    report_id UUID REFERENCES public.reports(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(report_id, user_id)
);

-- 6. Replace Functions
CREATE OR REPLACE FUNCTION increment_likes(row_id UUID) RETURNS void AS $$
BEGIN
  UPDATE public.reports SET likes_count = COALESCE(likes_count, 0) + 1 WHERE id = row_id;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION decrement_likes(row_id UUID) RETURNS void AS $$
BEGIN
  UPDATE public.reports SET likes_count = GREATEST(COALESCE(likes_count, 0) - 1, 0) WHERE id = row_id;
END;
$$ LANGUAGE plpgsql;

-- 7. Disable RLS or Enable Permissive RLS
-- To ensure your prototype works perfectly without blocking requests, we will 
-- enable RLS but add completely open policies for now.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_likes ENABLE ROW LEVEL SECURITY;

-- Profiles: Anyone can read, users can update their own
DROP POLICY IF EXISTS "Public profiles are viewable by everyone." ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone." ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can insert their own profile." ON public.profiles;
CREATE POLICY "Users can insert their own profile." ON public.profiles FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Users can update own profile." ON public.profiles;
CREATE POLICY "Users can update own profile." ON public.profiles FOR UPDATE USING (true);

-- Reports: Anyone can read, insert, and update
DROP POLICY IF EXISTS "Reports are viewable by everyone." ON public.reports;
CREATE POLICY "Reports are viewable by everyone." ON public.reports FOR SELECT USING (true);

DROP POLICY IF EXISTS "Anyone can insert reports." ON public.reports;
CREATE POLICY "Anyone can insert reports." ON public.reports FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update reports." ON public.reports;
CREATE POLICY "Anyone can update reports." ON public.reports FOR UPDATE USING (true);

-- Likes: Anyone can read, insert, delete
DROP POLICY IF EXISTS "Likes are viewable by everyone." ON public.report_likes;
CREATE POLICY "Likes are viewable by everyone." ON public.report_likes FOR SELECT USING (true);

DROP POLICY IF EXISTS "Anyone can insert likes." ON public.report_likes;
CREATE POLICY "Anyone can insert likes." ON public.report_likes FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can delete likes." ON public.report_likes;
CREATE POLICY "Anyone can delete likes." ON public.report_likes FOR DELETE USING (true);


-- 8. Create Storage Buckets (report-images and report-videos) safely
INSERT INTO storage.buckets (id, name, public)
VALUES ('report-images', 'report-images', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('report-videos', 'report-videos', true)
ON CONFLICT (id) DO NOTHING;

-- 9. Add Storage policies so anyone can select and upload
DROP POLICY IF EXISTS "Public Access Images" ON storage.objects;
CREATE POLICY "Public Access Images" ON storage.objects FOR SELECT USING (bucket_id = 'report-images');

DROP POLICY IF EXISTS "Public Access Videos" ON storage.objects;
CREATE POLICY "Public Access Videos" ON storage.objects FOR SELECT USING (bucket_id = 'report-videos');

DROP POLICY IF EXISTS "Upload Images" ON storage.objects;
CREATE POLICY "Upload Images" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'report-images');

DROP POLICY IF EXISTS "Upload Videos" ON storage.objects;
CREATE POLICY "Upload Videos" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'report-videos');


-- 10. Force cache reload
NOTIFY pgrst, 'reload schema';