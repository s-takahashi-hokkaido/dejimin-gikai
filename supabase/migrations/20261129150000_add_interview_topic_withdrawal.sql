-- AIインタビュー広場: 運営者による議題の取り下げ（P11）
--
-- 設計:
--   docs/20261112_2009_AIインタビュー広場_機能設計.md §5-2
--   docs/20261112_2009_AIインタビュー広場_設計思想.md 1-3・2-3・2-5
--   docs/20261112_2019_AIインタビュー広場_実装タスク分割.md（P11）
--
--   1. オープン中の議題を取り下げたら、同時にクローズする（closed_reason: withdrawn）。
--      取り下げた議題は必ずクローズ済みにする
--   2. 取り下げは取り消せない（取り下げの日時と理由を後から変えない）
--   3. 取り下げた議題には、論点分析（レポート）のバージョンを作らない
--   4. レポートを作る必要がある議題（list_interview_topics_awaiting_report）から、取り下げた議題を外す
--
-- オープン中のまま取り下げると、来訪者には見えず回答も受け付けない議題が「オープン中」として残り、
--   - 作成者の1枠（オープンは1人1つ。設計思想 2-3）をふさぎ続ける
--   - 回答が始まる前なら、作成者が編集・削除できてしまう
--   - 期限が来ると自動でクローズされ、だれにも見せないレポートを作ってしまう
-- ことになる。そこで、取り下げと同時に受付を終える（クローズする）。作成者の1枠は空き、次の議題をオープンできる。
-- 取り下げた議題は、来訪者の画面のどこにも出さない（取り下げていないことは、web の各画面と SQL 関数で確かめている）。

-- ---------------------------------------------------------------------------
-- 1. 取り下げた議題は必ずクローズ済み。オープン中に取り下げたときのクローズの理由は withdrawn
-- ---------------------------------------------------------------------------
alter table public.interview_topics
  drop constraint interview_topics_closed_reason_check,
  add constraint interview_topics_closed_reason_check
    check (closed_reason in ('manual', 'expired', 'withdrawn'));

-- これまでの制約では、オープン中のまま取り下げた行を作れた（管理画面には取り下げの操作が無かったので、あるとすれば SQL で直接書いたもの）。
-- 下の制約を足す前に、取り下げた日時にクローズした形へそろえる（変更履歴には「直接操作」として残る）
update public.interview_topics
set
  status = 'closed',
  closed_at = withdrawn_at,
  closed_reason = 'withdrawn'
where status = 'open'
  and withdrawn_at is not null;

alter table public.interview_topics
  -- 下書きに加えて、オープン中の議題も取り下げた状態にしない（取り下げるときにクローズする）
  drop constraint interview_topics_withdrawal_not_draft,
  add constraint interview_topics_withdrawal_requires_closed
    check (withdrawn_at is null or status = 'closed'),
  -- 取り下げでクローズした議題は、取り下げた日時にクローズしている
  add constraint interview_topics_withdrawn_close_matches_withdrawal check (
    closed_reason is distinct from 'withdrawn'
    or (withdrawn_at is not null and closed_at = withdrawn_at)
  );

comment on column public.interview_topics.closed_reason is
  'クローズの理由(manual:作成者がクローズ / expired:期限切れで自動クローズ / withdrawn:オープン中に運営者が取り下げた)';
comment on column public.interview_topics.withdrawn_at is
  '運営者が取り下げた日時（null は取り下げていない）。取り下げた議題は必ずクローズ済みで、取り下げは取り消せない';

-- ---------------------------------------------------------------------------
-- 2. 取り下げは取り消せない
-- ---------------------------------------------------------------------------
-- 取り下げた議題を来訪者の画面に戻す経路を作らない。理由も、取り下げた時点のまま残す（変更履歴にも残る）。
-- 管理画面は取り下げていない議題だけを条件に書き込むので、ここで止まるのは SQL などで直接書き換えたときだけ。
create function public.guard_interview_topic_withdrawal()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '取り下げた議題の取り下げ日時と理由は変えられません（取り下げは取り消せません）'
    using errcode = 'check_violation';
end;
$$;

comment on function public.guard_interview_topic_withdrawal() is
  '取り下げた議題の取り下げ日時と理由を変えさせない（取り下げを取り消させない）トリガー関数';

create trigger interview_topics_guard_withdrawal
  before update on public.interview_topics
  for each row
  when (
    old.withdrawn_at is not null
    and (
      new.withdrawn_at is distinct from old.withdrawn_at
      or new.withdrawn_reason is distinct from old.withdrawn_reason
    )
  )
  execute function public.guard_interview_topic_withdrawal();

-- ---------------------------------------------------------------------------
-- 3. 取り下げた議題には、論点分析のバージョンを作らない
-- ---------------------------------------------------------------------------
-- 取り下げた議題のレポートは来訪者に出さないので、作らない（AI の費用もかけない）。
-- 取り下げより前に始まっていた分析は止めずに最後まで走らせる（来訪者には出さない。管理画面では運営者だけが読める）。
-- 20261129090000_guard_topic_analysis_versions.sql の関数に、取り下げの確認を足したもの。
create or replace function public.guard_topic_analysis_version_subject()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
  v_withdrawn_at timestamptz;
begin
  if new.interview_topic_id is null then
    return new;
  end if;

  select status, withdrawn_at into v_status, v_withdrawn_at
  from public.interview_topics
  where id = new.interview_topic_id;

  -- 議題が無いときは、外部キーの違反として止まる
  if found and v_status <> 'closed' then
    raise exception 'クローズしていない議題は論点分析できません';
  end if;
  if found and v_withdrawn_at is not null then
    raise exception '取り下げた議題は論点分析できません';
  end if;

  return new;
end;
$$;

comment on function public.guard_topic_analysis_version_subject() is
  'クローズしていない議題と、取り下げた議題に、論点分析のバージョンを作らせない（付け替えさせない）トリガー関数';

-- ---------------------------------------------------------------------------
-- 4. レポートを作る（作り直す）必要がある議題から、取り下げた議題を外す
-- ---------------------------------------------------------------------------
-- 20261129090000_guard_topic_analysis_versions.sql の関数に、取り下げていない条件を足したもの。
-- 外さないと、定期実行が取り下げた議題を毎日拾い直し、DB のトリガー（3）に止められ続ける。
create or replace function public.list_interview_topics_awaiting_report(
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
    and t.withdrawn_at is null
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
  'レポート（論点分析）を作る・作り直す必要があるクローズ済みの議題（取り下げておらず、作成中・完了の版が無く、試した回数が上限未満で、失敗した版か完了した回答があるもの）';
