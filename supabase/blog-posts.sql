-- Starter blog posts. Safe to run more than once.
insert into public.posts (slug, cat, title, img, excerpt, body, published, author, created_at) values
('five-signs-job-anxiety', 'Work & stress', 'Five signs your job anxiety needs attention', 'assets/img/job.jpg', 'Sunday-night dread, constant checking of email, trouble switching off. Here is how to tell ordinary pressure from anxiety that needs support.', 'Most of us feel pressure at work. It becomes a problem when it does not switch off.

1. You dread Sunday evenings every week.
2. You check email late at night "just in case".
3. Small mistakes keep you awake.
4. You feel tired even after a full night of sleep.
5. You have started avoiding colleagues or meetings.

If three or more sound familiar, it is worth talking to someone. A few sessions of CBT can teach practical ways to set limits, quieten worry and sleep better.', true, 'Nani Gopal Das', now() - interval '3 days'),
('legal-anxiety-coping', 'Legal stress', 'Legal anxiety is real. Here is how to cope', 'assets/img/session.jpg', 'Court dates, uncertainty and waiting can take over your life. Some ways to keep steady while a case runs its course.', 'A legal case can last months or years. The uncertainty is often harder than the case itself.

Separate what you can control (preparing documents, speaking to your lawyer) from what you cannot (dates, the other side). Set a fixed "worry time" each day. Keep up sleep, food and movement.

Having practised at the Calcutta High Court, I understand how the process feels from the inside. Therapy can give you a steady place while it runs its course.', true, 'Nani Gopal Das', now() - interval '7 days'),
('exam-season-panic', 'Students', 'Exam season: keeping panic in check', 'assets/img/student.jpg', 'A simple plan for students and parents to get through exam weeks with less panic.', 'Panic before exams is common, and it is manageable.

Break study into 45-minute blocks with real breaks. Sleep at least seven hours; memory needs it. Before the exam, try slow breathing: in for four counts, out for six.

Parents: ask how they are feeling, not only how much they studied.', true, 'Nani Gopal Das', now() - interval '11 days'),
('couples-five-minute-checkin', 'Relationships', 'The five-minute check-in that saves arguments', 'assets/img/couple.jpg', 'A small daily habit that helps couples stay close and catch problems early.', 'Each evening, take five minutes, phones away. Each person shares one good thing from the day, one hard thing and one thing they need from the other.

Listen without fixing. Couples who keep this up often find small problems stop growing into big ones.', true, 'Nani Gopal Das', now() - interval '15 days')
on conflict (slug) do nothing;

-- Check: should show 1 settings row and the posts
select (select count(*) from public.settings) as settings_rows, (select count(*) from public.posts) as posts;
