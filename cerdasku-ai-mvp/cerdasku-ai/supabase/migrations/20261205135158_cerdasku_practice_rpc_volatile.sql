-- random() is volatile; mark the random practice feed accurately for PostgreSQL's planner.
alter function public.get_practice_questions_for_student(uuid, integer) volatile;
