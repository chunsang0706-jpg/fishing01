-- sky state per point (clear, cloud, rain, snow) and rows for the 12 freshwater points
alter table public.point_weather add column if not exists sky text check (sky in ('clear', 'cloud', 'rain', 'snow'));

insert into public.point_weather (point_id, lat, lon, sea, nx, ny) values
('river0',37.531,126.934,'I',59,126),
('river1',37.72,127.455,'I',68,130),
('river2',37.302,127.64,'I',71,121),
('river3',37.948,127.85,'I',75,135),
('river4',38.118,127.82,'I',74,139),
('river5',36.999,128.047,'I',78,115),
('river6',36.47,127.495,'I',69,103),
('river7',36.465,127.12,'I',63,103),
('river8',36.111,128.402,'I',85,96),
('river9',36.595,128.811,'I',92,106),
('river10',35.189,127.488,'I',70,75),
('river11',35.016,126.717,'I',56,71)
on conflict (point_id) do nothing;
