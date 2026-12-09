begin;
alter table public.events drop constraint events_duration_minutes_check;
alter table public.events add constraint events_duration_minutes_check
 check (duration_minutes >= 5 and (duration_minutes <= 480 or (event_kind = 'training' and type = 'Soustředění')));
alter table public.templates drop constraint templates_training_icon_check;
alter table public.templates add constraint templates_training_icon_check check(training_icon in ('running','stopwatch','swimming','dumbbell','wrestling','bench-press','cycling','tennis','football','hurdle-jump','track','martial-arts','skipping','road-cycling','rowing','rugby','water-polo','table-tennis','hiking','equestrian','ocr','trail','triathlon','run-workout','hiit','kettlebell','training-camp','social-event','none'));
alter table public.events drop constraint events_training_icon_check;
alter table public.events add constraint events_training_icon_check check(training_icon in ('running','stopwatch','swimming','dumbbell','wrestling','bench-press','cycling','tennis','football','hurdle-jump','track','martial-arts','skipping','road-cycling','rowing','rugby','water-polo','table-tennis','hiking','equestrian','ocr','trail','triathlon','run-workout','hiit','kettlebell','training-camp','social-event','none'));
commit;
