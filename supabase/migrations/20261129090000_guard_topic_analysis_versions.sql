-- AIインタビュー広場: 議題の論点分析（レポート）を、クローズ後に1つだけ走らせる（P9）
--
-- 設計:
--   docs/20261112_2009_AIインタビュー広場_機能設計.md §2（決定事項5・6・24）・§6
--   docs/20261112_2009_AIインタビュー広場_設計思想.md 2-5
--   docs/20261112_2019_AIインタビュー広場_実装タスク分割.md（P9）
--
--   1. 議題の分析のバージョンは、失敗したもの以外は議題ごとに1つまで
--      （作成中・完了のバージョンがあるあいだは、次のバージョンを作れない）
--   2. クローズしていない議題には、分析のバージョンを作れない
--   3. レポートを作る（作り直す）必要がある議題を返す（定期実行の拾い直し。list_interview_topics_awaiting_report）
--
-- 分析は、作成者の手動クローズ・期限切れの自動クローズ（cron の内部 API）・失敗後の自動再実行・
-- 運営者の再実行の4つの経路から始まる。経路が重なっても（クローズの直後に cron が回る、内部 API を続けて2回呼ぶなど）
-- 同じ議題の分析が二重に走らないよう、アプリ層で確かめたうえで DB でも止める。
-- 完了したバージョンがある議題にも次のバージョンを作れないので、完了したレポートを作り直す経路も無い（設計思想 2-5）。
--
-- 議案の分析（bill_id の行）は対象にしない。これまでどおり、運営者がボタンで何度でも走らせられる。

-- ---------------------------------------------------------------------------
-- 1. 議題ごとに、失敗以外のバージョンは1つまで
-- ---------------------------------------------------------------------------
create unique index topic_analysis_versions_one_active_per_interview_topic
  on public.topic_analysis_versions (interview_topic_id)
  where interview_topic_id is not null and status <> 'failed';

comment on index public.topic_analysis_versions_one_active_per_interview_topic is
  '議題の論点分析は、失敗したもの以外は議題ごとに1つまで（作成中・完了の版があれば次の版を作れない）';

-- ---------------------------------------------------------------------------
-- 2. クローズしていない議題には、分析のバージョンを作れない
-- ---------------------------------------------------------------------------
-- オープン中に分析すると、途中経過が出てしまう（設計思想 2-5）。クローズは取り消せないので、
-- 確かめた後に状態が戻ることは無く、議題の行をロックしなくてよい。
create function public.guard_topic_analysis_version_subject()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
begin
  if new.interview_topic_id is null then
    return new;
  end if;

  select status into v_status
  from public.interview_topics
  where id = new.interview_topic_id;

  -- 議題が無いときは、外部キーの違反として止まる
  if found and v_status <> 'closed' then
    raise exception 'クローズしていない議題は論点分析できません';
  end if;

  return new;
end;
$$;

comment on function public.guard_topic_analysis_version_subject() is
  'クローズしていない議題に、論点分析のバージョンを作らせない（付け替えさせない）トリガー関数';

create trigger topic_analysis_versions_guard_subject
  before insert or update of interview_topic_id on public.topic_analysis_versions
  for each row execute function public.guard_topic_analysis_version_subject();

-- ---------------------------------------------------------------------------
-- 3. レポートを作る（作り直す）必要がある議題
-- ---------------------------------------------------------------------------
-- 定期実行（admin の内部 API）が、作り損ねた議題と自動の再実行が止まった議題を拾い直すために使う。
-- クローズ済みの議題は増え続けるので、全件をアプリに読まず（PostgREST は1回に1000行まで）、DB で絞る。
--
-- 返すのは、次のすべてを満たすクローズ済みの議題（古いクローズ順）:
--   - 作成中・完了のバージョンが無い
--   - これまでのバージョンの数が p_max_attempts 未満（自動で試す回数の上限。K9）
--   - 失敗したバージョンがあるか、クローズ時点で完了したインタビューが1件以上ある
--     （回答が0件の議題は「回答なし」なので入れない。機能設計 §6-1）
-- アプリ層の decideTopicAnalysisStart（mode: auto）と同じ判定。
create function public.list_interview_topics_awaiting_report(
  p_max_attempts integer
)
returns setof uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select t.id
  from public.interview_topics t
  where t.status = 'closed'
    and not exists (
      select 1
      from public.topic_analysis_versions v
      where v.interview_topic_id = t.id
        and v.status <> 'failed'
    )
    and (
      select count(*)
      from public.topic_analysis_versions v
      where v.interview_topic_id = t.id
    ) < p_max_attempts
    and (
      exists (
        select 1
        from public.topic_analysis_versions v
        where v.interview_topic_id = t.id
      )
      or exists (
        select 1
        from public.interview_sessions s
        join public.interview_configs c on c.id = s.interview_config_id
        where c.interview_topic_id = t.id
          and s.completed_at is not null
          and s.completed_at <= t.closed_at
      )
    )
  order by t.closed_at, t.id;
$$;

comment on function public.list_interview_topics_awaiting_report(integer) is
  'レポート（論点分析）を作る・作り直す必要があるクローズ済みの議題（作成中・完了の版が無く、試した回数が上限未満で、失敗した版か完了した回答があるもの）';

revoke execute on function public.list_interview_topics_awaiting_report(integer) from public;
revoke execute on function public.list_interview_topics_awaiting_report(integer) from anon;
revoke execute on function public.list_interview_topics_awaiting_report(integer) from authenticated;
grant execute on function public.list_interview_topics_awaiting_report(integer) to service_role;
