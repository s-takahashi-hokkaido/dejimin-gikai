-- AIインタビュー広場: 回答が始まった議題は、タイトル・本文を変えられず、削除もできないようにする
--
-- 設計:
--   docs/20261112_2009_AIインタビュー広場_機能設計.md §3（決定事項13・14）
--   docs/20261112_2009_AIインタビュー広場_設計思想.md 2-7
--   docs/20261112_2019_AIインタビュー広場_実装タスク分割.md（P3）
--
-- 「回答が始まった」は、その議題のインタビュー設定にインタビューセッションが1件でもあること（完了を待たない）。
-- 管理画面の Server Action でも同じ判定をするが、確かめてから書き込むまでの間に回答が始まった場合に備えて、DB でも止める。
-- 特に削除は、議題 → インタビュー設定 → セッション → 会話ログ・レポートが on delete cascade でつながっているので、
-- 止め損ねると回答ごと消えてしまう（設計思想 2-7「不利な結果を議題ごと消せてしまう」）。
--
-- 確かめる前に、議題のインタビュー設定の行を FOR UPDATE でロックする。
-- セッションを作るときは外部キーの確認で設定の行を FOR KEY SHARE でロックするので、
--   - 作成中のセッションがあれば、そのコミットを待ってから確かめる
--     （READ COMMITTED では関数の中の文ごとにスナップショットを取り直すので、待った後の確認でそのセッションが見える）
--   - 確かめた後は、この更新・削除が終わるまでセッションを作れない（削除なら、設定が消えるのでセッションの作成が失敗する）
-- ことになり、「確かめた直後に回答が始まる」すき間が残らない。
--
-- 状態の変更（オープン・クローズ）と取り下げ（P11）は、回答があっても行う必要があるので止めない。
-- インタビュー設定（テーマ・質問）の変更はアプリ層で止めている（P2b）。

create function public.guard_interview_topic_with_responses()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform 1
  from public.interview_configs
  where interview_topic_id = old.id
  for update;

  if exists (
    select 1
    from public.interview_sessions s
    join public.interview_configs c on c.id = s.interview_config_id
    where c.interview_topic_id = old.id
  ) then
    if tg_op = 'DELETE' then
      raise exception '回答が始まった議題は削除できません'
        using errcode = 'check_violation';
    end if;
    raise exception '回答が始まった議題のタイトルと本文は変えられません'
      using errcode = 'check_violation';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

comment on function public.guard_interview_topic_with_responses() is
  '回答（インタビューセッション）が1件でもある議題の、タイトル・本文の変更と削除を止めるトリガー関数';

-- タイトルか本文が実際に変わるときだけ確かめる（状態の変更・取り下げ・作成者の削除による set null は止めない）
create trigger interview_topics_guard_update_with_responses
  before update of title, body_md on public.interview_topics
  for each row
  when (
    new.title is distinct from old.title
    or new.body_md is distinct from old.body_md
  )
  execute function public.guard_interview_topic_with_responses();

create trigger interview_topics_guard_delete_with_responses
  before delete on public.interview_topics
  for each row execute function public.guard_interview_topic_with_responses();
