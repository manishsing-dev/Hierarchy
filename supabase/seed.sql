-- Seed shared tree settings
insert into public.tree_settings (id, family_title, default_theme, default_palette)
values (1, 'The Tiwari Family', 'dark', 'rainbow')
on conflict (id) do nothing;

-- Seed 12 family members
insert into public.family_members (id, name, role, gen, birth, death, terms, location, bio, photo_url, photo_path, sort_order) values
  ('ram',     'Ram Prasad Tiwari',  'Grandfather', 0, '1928', '2004', 'm', '', '', 'https://xdawimqyoyuodadqhrxr.supabase.co/storage/v1/object/public/portraits/seed/ram.png',     'seed/ram.png',     0),
  ('kamla',   'Kamla Tiwari',       'Grandmother', 0, '1932', '2010', 'f', '', '', 'https://xdawimqyoyuodadqhrxr.supabase.co/storage/v1/object/public/portraits/seed/kamla.png',   'seed/kamla.png',   1),
  ('shiv',    'Shiv Kumar Sharma',  'Grandfather', 0, '1930', '2001', 'm', '', '', 'https://xdawimqyoyuodadqhrxr.supabase.co/storage/v1/object/public/portraits/seed/shiv.png',    'seed/shiv.png',    2),
  ('sushila', 'Sushila Sharma',     'Grandmother', 0, '1935', '2012', 'f', '', '', 'https://xdawimqyoyuodadqhrxr.supabase.co/storage/v1/object/public/portraits/seed/sushila.png', 'seed/sushila.png', 3),
  ('amit',    'Amit Tiwari',        'Father',      1, '1965', '',     'm', '', '', 'https://xdawimqyoyuodadqhrxr.supabase.co/storage/v1/object/public/portraits/seed/amit.png',    'seed/amit.png',    4),
  ('neeta',   'Neeta Tiwari',       'Mother',      1, '1968', '',     'f', '', '', 'https://xdawimqyoyuodadqhrxr.supabase.co/storage/v1/object/public/portraits/seed/neeta.png',   'seed/neeta.png',   5),
  ('rohit',   'Rohit Tiwari',       'Brother',     2, '1998', '',     'm', '', '', 'https://xdawimqyoyuodadqhrxr.supabase.co/storage/v1/object/public/portraits/seed/rohit.png',   'seed/rohit.png',   6),
  ('pooja',   'Pooja Tiwari',       'Sister',      2, '2004', '',     'f', '', '', 'https://xdawimqyoyuodadqhrxr.supabase.co/storage/v1/object/public/portraits/seed/pooja.png',   'seed/pooja.png',   7),
  ('nitesh',  'Nitesh Tiwari',      'You',         2, '2001', '',     'm', '', 'Our family story starts with a single connection.', 'https://xdawimqyoyuodadqhrxr.supabase.co/storage/v1/object/public/portraits/seed/nitesh.png',  'seed/nitesh.png',  8),
  ('ananya',  'Ananya Singh',       'Spouse',      2, '2002', '',     'f', '', '', 'https://xdawimqyoyuodadqhrxr.supabase.co/storage/v1/object/public/portraits/seed/ananya.png',  'seed/ananya.png',  9),
  ('aarav',   'Aarav Tiwari',       'Son',         3, '2020', '',     'm', '', '', 'https://xdawimqyoyuodadqhrxr.supabase.co/storage/v1/object/public/portraits/seed/aarav.png',   'seed/aarav.png',   10),
  ('myra',    'Myra Tiwari',        'Daughter',    3, '2022', '',     'f', '', '', 'https://xdawimqyoyuodadqhrxr.supabase.co/storage/v1/object/public/portraits/seed/myra.png',    'seed/myra.png',    11)
on conflict (id) do nothing;

-- Link partners symmetrically
update public.family_members set spouse_id = case id
  when 'ram' then 'kamla'
  when 'kamla' then 'ram'
  when 'shiv' then 'sushila'
  when 'sushila' then 'shiv'
  when 'amit' then 'neeta'
  when 'neeta' then 'amit'
  when 'nitesh' then 'ananya'
  when 'ananya' then 'nitesh'
  else spouse_id
end
where id in ('ram','kamla','shiv','sushila','amit','neeta','nitesh','ananya');

-- Seed parent -> child edges
insert into public.family_relationships (parent_id, child_id) values
  ('ram',     'amit'),
  ('kamla',   'amit'),
  ('shiv',    'neeta'),
  ('sushila', 'neeta'),
  ('amit',    'rohit'),
  ('neeta',   'rohit'),
  ('amit',    'pooja'),
  ('neeta',   'pooja'),
  ('amit',    'nitesh'),
  ('neeta',   'nitesh'),
  ('nitesh',  'aarav'),
  ('ananya',  'aarav'),
  ('nitesh',  'myra'),
  ('ananya',  'myra')
on conflict (parent_id, child_id) do nothing;
