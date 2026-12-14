-- =====================================================================
-- MTC BEYOND THE BOOK — 03 · Initial configuration (not demo data)
-- Categories, scoring criteria and settings are configuration that the
-- administration can edit from the admin portal. No books are seeded:
-- the approved reading list must be uploaded by the administration.
-- =====================================================================

insert into public.reading_categories (slug, name_ar, name_en, description_ar, description_en, sort_order) values
  ('literature-culture', 'الأدب والثقافة', 'Literature & Culture',
   'أعمال أدبية وفكرية توسّع أفق القارئ وتعمّق صلته باللغة والثقافة.',
   'Literary and intellectual works that broaden perspective and deepen cultural literacy.', 1),
  ('science-technology', 'العلوم والتكنولوجيا', 'Science & Technology',
   'كتب تشرح المفاهيم العلمية والتقنية وأثرها في المستقبل.',
   'Books explaining scientific and technological ideas and their impact on the future.', 2),
  ('leadership-strategy', 'القيادة والاستراتيجية', 'Leadership & Strategy',
   'مبادئ القيادة واتخاذ القرار والتفكير الاستراتيجي.',
   'Principles of leadership, decision-making and strategic thinking.', 3),
  ('personal-development', 'تطوير الذات', 'Personal Development',
   'مهارات التعلّم والانضباط وبناء العادات والتفكير الناقد.',
   'Learning skills, discipline, habit building and critical thinking.', 4),
  ('omani-history-identity', 'التاريخ والهوية العُمانية', 'Omani History & Identity',
   'تاريخ سلطنة عُمان وتراثها وهويتها الوطنية.',
   'The history, heritage and national identity of the Sultanate of Oman.', 5),
  ('economics-entrepreneurship', 'الاقتصاد وريادة الأعمال', 'Economics & Entrepreneurship',
   'أساسيات الاقتصاد والابتكار وريادة الأعمال.',
   'Foundations of economics, innovation and entrepreneurship.', 6)
on conflict (slug) do nothing;

insert into public.evaluation_criteria (key, label_ar, label_en, max_score, sort_order) values
  ('understanding', 'فهم الكتاب', 'Understanding of the book', 25, 1),
  ('summary', 'جودة التلخيص', 'Quality of the summary', 25, 2),
  ('analysis', 'التفكير الناقد والتحليل', 'Critical thinking and analysis', 20, 3),
  ('application', 'التطبيق العملي', 'Practical application', 20, 4),
  ('knowledge', 'التقييم المعرفي', 'Knowledge assessment', 10, 5)
on conflict (key) do nothing;

insert into public.system_settings (key, value) values
  ('registration_open', 'true'),
  ('assessment_duration_minutes', '10'),
  ('questions_per_assessment', '5'),
  ('max_attempts', '1'),
  ('show_score_to_reader', 'true'),
  ('show_answers_to_reader', 'false'),
  ('evaluation_due_days', '7')
on conflict (key) do nothing;
