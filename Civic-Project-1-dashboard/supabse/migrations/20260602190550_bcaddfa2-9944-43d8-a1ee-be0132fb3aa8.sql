
CREATE POLICY "Authenticated can view report images"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'report-images');

CREATE POLICY "Users can upload to their own folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'report-images' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users can delete own images"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'report-images' AND (storage.foldername(name))[1] = auth.uid()::text);
