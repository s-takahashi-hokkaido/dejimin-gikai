-- AIインタビュー広場: 来訪者画面（web）の広場トップに出す、オープン中の議題のランダム一覧（P5）
--
-- 設計:
--   docs/20261112_2009_AIインタビュー広場_機能設計.md §4-4
--   docs/20261112_2009_AIインタビュー広場_設計思想.md 2-4
--   docs/20261112_2019_AIインタビュー広場_実装タスク分割.md（P5）
--
-- 並び順は「議題 ID と seed から計算したハッシュ値」の昇順にする。
-- 同じ seed なら何ページ目でも順序が同じなので、ページを送っても同じ議題が2回出ない。
-- 人気順・新着順は使わない（有名な議員・更新の多い議員に偏るため。設計思想 2-4）。
-- Supabase の JS クライアントは式で並べ替えられないので、SQL 関数にする。
--
-- 閲覧中に議題が増えるとページの境界がずれて、同じ議題が2回出ることがある。
-- それを防ぐため、seed を発行した時刻（p_opened_before）より後にオープンした議題は含めない。
-- 閲覧中にクローズ・取り下げされた議題は、1件飛ぶだけで重複はしないので許容する（機能設計 §4-4）。
--
-- 検索の対象は、タイトル・本文・作成者名・会派名。作成者名と会派名は、オープン時点の写し（K7）で探す。
-- 一覧のカードにも写しを出すので、カードに出ている名前で探せる。
-- 検索語は文字どおりに部分一致させる（LIKE の % _ \ をエスケープする。web の build-ilike-or-filter と同じ考え方）。

create function public.list_open_plaza_topics(
  p_seed text,
  p_opened_before timestamptz,
  p_keyword text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  title text,
  author_display_name text,
  author_role text,
  author_faction_name text,
  closes_at timestamptz,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      case
        when nullif(btrim(p_keyword), '') is null then null
        else '%'
          || replace(replace(replace(btrim(p_keyword), '\', '\\'), '%', '\%'), '_', '\_')
          || '%'
      end as pattern
  )
  select
    t.id,
    t.title,
    t.author_display_name,
    t.author_role,
    t.author_faction_name,
    t.closes_at,
    count(*) over () as total_count
  from public.interview_topics t
  cross join params p
  where t.status = 'open'
    -- 取り下げた議題は来訪者画面に出さない（P11）
    and t.withdrawn_at is null
    and t.opened_at <= p_opened_before
    and (
      p.pattern is null
      or t.title ilike p.pattern
      or t.body_md ilike p.pattern
      or t.author_display_name ilike p.pattern
      or t.author_faction_name ilike p.pattern
    )
  -- md5 の衝突は実際には起きないが、起きても順序が決まるよう ID で並べる
  order by md5(t.id::text || coalesce(p_seed, '')), t.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

comment on function public.list_open_plaza_topics(text, timestamptz, text, integer, integer) is
  'AIインタビュー広場の来訪者画面の一覧。オープン中で取り下げていない議題を、seed で決まるランダムな順に返す。'
  'p_opened_before（seed の発行時刻）より後にオープンした議題は含めない。total_count は絞り込み後の件数';

-- 関数権限: service_role のみ実行可（ほかの関数と同じ方針）
revoke execute on function public.list_open_plaza_topics(text, timestamptz, text, integer, integer) from public;
revoke execute on function public.list_open_plaza_topics(text, timestamptz, text, integer, integer) from anon;
revoke execute on function public.list_open_plaza_topics(text, timestamptz, text, integer, integer) from authenticated;
grant execute on function public.list_open_plaza_topics(text, timestamptz, text, integer, integer) to service_role;
