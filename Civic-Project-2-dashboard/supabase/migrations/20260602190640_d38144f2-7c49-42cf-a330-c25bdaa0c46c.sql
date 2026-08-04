
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  IF NEW.status = 'resolved' AND OLD.status IS DISTINCT FROM 'resolved' THEN
    NEW.resolved_at = now();
  END IF;
  RETURN NEW;
END;
$$;

DROP POLICY "Public insert reports" ON public.reports;
DROP POLICY "Public update reports" ON public.reports;

CREATE POLICY "Anyone can submit a report" ON public.reports
  FOR INSERT WITH CHECK (status = 'pending');

CREATE POLICY "Anyone can update report status" ON public.reports
  FOR UPDATE USING (true) WITH CHECK (status IN ('pending','in_progress','resolved'));
