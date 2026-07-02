import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://xuexbbsqndmmciidraei.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh1ZXhiYnNxbmRtbWNpaWRyYWVpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA2NzgwOTksImV4cCI6MjA5NjI1NDA5OX0.8BQ87Xz5_vW_xViv4RRmDWhOAFj6ww0Vy_lwxBM4A5M';

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey
);
