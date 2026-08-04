
CREATE POLICY "Public read report media" ON storage.objects
  FOR SELECT USING (bucket_id = 'report-media');
CREATE POLICY "Public upload report media" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'report-media');
