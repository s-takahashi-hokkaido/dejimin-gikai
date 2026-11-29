-- AIインタビュー広場: 来訪者画面（web）のレポート一覧（/plaza/reports）に出す、クローズ済みの議題のランダム一覧（P10）
--
-- 設計:
--   docs/20261112_2009_AIインタビュー広場_機能設計.md §4-2・§4-3・§4-7・§6-3
--   docs/20261112_2009_AIインタビュー広場_設計思想.md 2-4・2-9
--   docs/20261112_2019_AIインタビュー広場_実装タスク分割.md（P10、決定事項 K5）
--
-- 並び順は、広場トップ（list_open_plaza_topics。P5）と同じく「議題 ID と seed から計算したハッシュ値」の昇順にする。
-- レポート一覧もランダムにする（K5）。人気順・新着順・回答数順は使わない（設計思想 2-4）。
--
-- 閲覧中に議題がクローズされると、ページの境界がずれて同じ議題が2回出ることがある。
-- それを防ぐため、seed を発行した時刻（p_closed_before）より後にクローズした議題は含めない。
-- 閲覧中に取り下げられた議題は、1件飛ぶだけで重複はしないので許容する（P5 と同じ）。
--
-- 回答数（responses_count）は、カードに出す数と「回答数不足」のバッジに使う（機能設計 §4-3・§6-3）。
--   - 完了したレポートがあれば、そのレポートが材料にした数（intermediate_results.sessions_count。P8）
--   - 無ければ、クローズ時点で完了したインタビューの数（P8 の countCompletedInterviewSessions と同じ数え方）
-- 議題詳細のレポートの欄（web）と admin の議題詳細も同じ数を出す。
--
-- レポートの状態は、議題の分析のバージョンの状態（新しい順）を report_version_statuses で返し、
-- アプリ層の resolveTopicReportState（@dejimin-gikai/shared/topic-report）で決める（判定を1か所に置くため）。
--
-- 回答数とバージョンは、1ページ分の議題についてだけ数える（クローズ済みの議題は増え続けるので、全件では数えない）。

create function public.list_closed_plaza_topics(
  p_seed text,
  p_closed_before timestamptz,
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
  opened_at timestamptz,
  closed_at timestamptz,
  responses_count integer,
  report_version_statuses text[],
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
  ),
  page as (
    select
      t.id,
      t.title,
      t.author_display_name,
      t.author_role,
      t.author_faction_name,
      t.opened_at,
      t.closed_at,
      md5(t.id::text || coalesce(p_seed, '')) as sort_key,
      count(*) over () as total_count
    from public.interview_topics t
    cross join params p
    where t.status = 'closed'
      -- 取り下げた議題は来訪者画面に出さない（P11）
      and t.withdrawn_at is null
      and t.closed_at <= p_closed_before
      and (
        p.pattern is null
        or t.title ilike p.pattern
        or t.body_md ilike p.pattern
        or t.author_display_name ilike p.pattern
        or t.author_faction_name ilike p.pattern
      )
    -- md5 の衝突は実際には起きないが、起きても順序が決まるよう ID で並べる
    order by sort_key, t.id
    limit least(greatest(coalesce(p_limit, 20), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select
    pg.id,
    pg.title,
    pg.author_display_name,
    pg.author_role,
    pg.author_faction_name,
    pg.opened_at,
    pg.closed_at,
    coalesce(v.completed_sessions_count, s.completed_sessions_count)::integer
      as responses_count,
    coalesce(v.statuses, '{}'::text[]) as report_version_statuses,
    pg.total_count
  from page pg
  left join lateral (
    select
      array_agg(av.status order by av.version desc) as statuses,
      -- 0 以上の整数のときだけ読む（web の readReportSessionsCount と同じ。読めなければ数え直した数を使う）
      max(
        case
          when jsonb_typeof(av.intermediate_results -> 'sessions_count') = 'number'
            and (av.intermediate_results ->> 'sessions_count')::numeric >= 0
            and (av.intermediate_results ->> 'sessions_count')::numeric
              = trunc((av.intermediate_results ->> 'sessions_count')::numeric)
            then (av.intermediate_results ->> 'sessions_count')::numeric::integer
        end
      ) filter (where av.status = 'completed') as completed_sessions_count
    from public.topic_analysis_versions av
    where av.interview_topic_id = pg.id
  ) v on true
  left join lateral (
    select count(*) as completed_sessions_count
    from public.interview_sessions se
    join public.interview_configs c on c.id = se.interview_config_id
    where c.interview_topic_id = pg.id
      and se.completed_at is not null
      and se.completed_at <= pg.closed_at
  ) s on true
  order by pg.sort_key, pg.id;
$$;

comment on function public.list_closed_plaza_topics(text, timestamptz, text, integer, integer) is
  'AIインタビュー広場の来訪者画面のレポート一覧。クローズ済みで取り下げていない議題を、seed で決まるランダムな順に返す。'
  'p_closed_before（seed の発行時刻）より後にクローズした議題は含めない。'
  'responses_count は完了したレポートの材料にした回答の数（無ければクローズ時点で完了した回答の数）、'
  'report_version_statuses は論点分析のバージョンの状態（新しい順）、total_count は絞り込み後の件数';

-- 関数権限: service_role のみ実行可（ほかの関数と同じ方針）
revoke execute on function public.list_closed_plaza_topics(text, timestamptz, text, integer, integer) from public;
revoke execute on function public.list_closed_plaza_topics(text, timestamptz, text, integer, integer) from anon;
revoke execute on function public.list_closed_plaza_topics(text, timestamptz, text, integer, integer) from authenticated;
grant execute on function public.list_closed_plaza_topics(text, timestamptz, text, integer, integer) to service_role;
