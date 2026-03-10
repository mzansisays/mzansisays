import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async () => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const { count: newUsers } = await supabase
    .from('users')
    .select('*', { count: 'exact', head: true })
    .gte('created_at', yesterday.toISOString())
    .lt('created_at', today.toISOString());

  const { count: totalUsers } = await supabase
    .from('users')
    .select('*', { count: 'exact', head: true });

  const { count: newReports } = await supabase
    .from('reports')
    .select('*', { count: 'exact', head: true })
    .gte('created_at', yesterday.toISOString())
    .lt('created_at', today.toISOString());

  const { count: activeIncidents } = await supabase
    .from('incidents')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'active');

  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${Deno.env.get('RESEND_API_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'MzansiSays <noreply@mzansisays.co.za>',
      to: 'mzansisays@gmail.com',
      subject: `🦅 MzansiSays daily — ${newUsers} new users`,
      text: `Good morning.\n\nYesterday:\n- New users: ${newUsers}\n- New reports: ${newReports}\n\nOverall:\n- Total users: ${totalUsers}\n- Active incidents right now: ${activeIncidents}`,
    }),
  });

  return new Response('ok', { status: 200 });
});