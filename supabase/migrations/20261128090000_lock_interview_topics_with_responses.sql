-- AIインタビュー広場: 議題のオープンと、回答が始まった議題のロックを DB で守る（P3）
--
-- 設計:
--   docs/20261112_2009_AIインタビュー広場_機能設計.md §3（決定事項13・14）
--   docs/20261112_2009_AIインタビュー広場_設計思想.md 2-3・2-7
--   docs/20261112_2019_AIインタビュー広場_実装タスク分割.md（P3）
--
--   1. 回答が始まった議題は、タイトル・本文を変えられず、削除もできない
--   2. 回答が始まった議題は、インタビュー設定（テーマ・目安時間など）と質問を変えられない。
--      オープン中の議題は、テーマを空にできない
--   3. 議題の質問を1つのトランザクションで置き換える（replace_topic_interview_questions）
--   4. 議題を、本文・テーマ・質問がそろっていることを確かめながらオープンする（open_interview_topic）
--
-- 「回答が始まった」は、その議題のインタビュー設定にインタビューセッションが1件でもあること（完了を待たない）。
-- 管理画面の Server Action でも同じ判定をするが、確かめてから書き込むまでの間に回答が始まった場合に備えて、DB でも止める。
-- 特に削除は、議題 → インタビュー設定 → セッション → 会話ログ・レポートが on delete cascade でつながっているので、
-- 止め損ねると回答ごと消えてしまう（設計思想 2-7「不利な結果を議題ごと消せてしまう」）。
--
-- ロックの考え方:
--   確かめる前に、議題のインタビュー設定の行を FOR UPDATE でロックする。
--   セッションを作るときは外部キーの確認で設定の行を FOR KEY SHARE でロックするので、
--     - 作成中のセッションがあれば、そのコミットを待ってから確かめる
--       （READ COMMITTED では関数の中の文ごとにスナップショットを取り直すので、待った後の確認でそのセッションが見える）
--     - 確かめた後は、この書き込みが終わるまでセッションを作れない（削除なら、設定が消えるのでセッションの作成が失敗する）
--   ことになり、「確かめた直後に回答が始まる」すき間が残らない。
--   議題の行と設定の行の両方をロックするときは、議題 → 設定 の順にする（デッドロックを避けるため）。
--
-- 業務ルールで止めるときは、errcode を指定せずに raise する（SQLSTATE P0001）。
-- メッセージは日本語で書き、管理画面はそのまま利用者に見せる。

-- ---------------------------------------------------------------------------
-- 1. 回答が始まった議題のタイトル・本文の変更と削除を止める
-- ---------------------------------------------------------------------------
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
      raise exception '回答が始まった議題は削除できません';
    end if;
    raise exception '回答が始まった議題のタイトルと本文は変えられません';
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

-- ---------------------------------------------------------------------------
-- 2. 議題のインタビュー設定と質問の変更を止める（議案の設定は対象外）
-- ---------------------------------------------------------------------------
create function public.guard_topic_interview_content()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_config_id uuid;
  v_topic_status text;
begin
  if tg_table_name = 'interview_configs' then
    v_config_id := old.id;
  elsif tg_op = 'INSERT' then
    v_config_id := new.interview_config_id;
  else
    v_config_id := old.interview_config_id;
  end if;

  -- 議題の設定だけを対象にする。議案の設定と、議題の削除に連なって消えている途中の設定は素通りさせる
  perform 1
  from public.interview_configs
  where id = v_config_id
    and interview_topic_id is not null
  for update;

  if found then
    if exists (
      select 1
      from public.interview_sessions
      where interview_config_id = v_config_id
    ) then
      raise exception '回答が始まった議題のインタビュー設定は変えられません';
    end if;

    -- オープン中の議題は、オープンの条件（テーマがあること）を後から崩せない。
    -- SQL の and は左から順に評価するとは限らないので、質問の行で new.themes を読まないよう if を分ける
    if tg_table_name = 'interview_configs' then
      if coalesce(cardinality(new.themes), 0) = 0 then
        select t.status into v_topic_status
        from public.interview_topics t
        where t.id = old.interview_topic_id;

        if v_topic_status = 'open' then
          raise exception 'オープン中の議題は、テーマを空にできません';
        end if;
      end if;
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

comment on function public.guard_topic_interview_content() is
  '議題のインタビュー設定と質問について、回答が始まった後の変更と、オープン中にテーマを空にすることを止めるトリガー関数（議案の設定は対象外）';

-- 設定は、中身が実際に変わるときだけ確かめる（updated_at だけの更新は止めない）
create trigger interview_configs_guard_topic_content
  before update on public.interview_configs
  for each row
  when (
    old.interview_topic_id is not null
    and (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at')
  )
  execute function public.guard_topic_interview_content();

create trigger interview_questions_guard_topic_content
  before insert or update or delete on public.interview_questions
  for each row execute function public.guard_topic_interview_content();

-- ---------------------------------------------------------------------------
-- 3. 議題の質問を1つのトランザクションで置き換える
-- ---------------------------------------------------------------------------
-- 消してから入れ直すので、別々の要求で行うと、入れ直しに失敗したときや、その間に回答が始まったときに
-- 質問が無いままになる。1つの関数（1つのトランザクション）で行い、設定の行をロックしている間に終える。
create function public.replace_topic_interview_questions(
  p_config_id uuid,
  p_questions jsonb
) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_topic_status text;
begin
  perform 1
  from public.interview_configs
  where id = p_config_id
    and interview_topic_id is not null
  for update;

  if not found then
    raise exception '議題のインタビュー設定が見つかりません';
  end if;

  -- 回答が始まっていれば、質問の削除・追加のトリガー（guard_topic_interview_content）が止める
  delete from public.interview_questions
  where interview_config_id = p_config_id;

  insert into public.interview_questions (
    interview_config_id,
    question,
    follow_up_guide,
    quick_replies,
    question_order
  )
  select
    p_config_id,
    q.question,
    q.follow_up_guide,
    q.quick_replies,
    q.question_order
  from jsonb_to_recordset(coalesce(p_questions, '[]'::jsonb)) as q(
    question text,
    follow_up_guide text,
    quick_replies text[],
    question_order integer
  );

  -- オープン中の議題は、質問を空にできない（ロックの後に読むので、並行するオープンの結果も見える）
  if not exists (
    select 1
    from public.interview_questions
    where interview_config_id = p_config_id
  ) then
    select t.status into v_topic_status
    from public.interview_configs c
    join public.interview_topics t on t.id = c.interview_topic_id
    where c.id = p_config_id;

    if v_topic_status = 'open' then
      raise exception 'オープン中の議題は、質問を空にできません';
    end if;
  end if;
end;
$$;

comment on function public.replace_topic_interview_questions(uuid, jsonb) is
  '議題のインタビュー設定の質問を、指定した質問の並びに1つのトランザクションで置き換える';

-- 管理画面（Service Role）からのみ呼ぶ
revoke execute on function public.replace_topic_interview_questions(uuid, jsonb) from public;
revoke execute on function public.replace_topic_interview_questions(uuid, jsonb) from anon;
revoke execute on function public.replace_topic_interview_questions(uuid, jsonb) from authenticated;
grant execute on function public.replace_topic_interview_questions(uuid, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- 4. 議題をオープンする
-- ---------------------------------------------------------------------------
-- 本文・テーマ・質問がそろっていることを、議題と設定の行をロックしたまま確かめてから状態を変える。
-- 確かめてから書くまでの間に、別の画面でテーマや質問が空にされてもオープンしない。
--
-- 戻り値:
--   opened       オープンした
--   not_updated  議題が無いか、その人の下書きでない
--   not_ready    本文・テーマ・質問のどれかが無い
--   already_open その人にオープン中の議題がすでにある（部分ユニークインデックス）
create function public.open_interview_topic(
  p_topic_id uuid,
  p_author_user_id uuid,
  p_opened_at timestamptz,
  p_closes_at timestamptz,
  p_author_display_name text,
  p_author_role text,
  -- 出馬者は会派を持たないので省略できる
  p_author_faction_name text default null
) returns text
language plpgsql
set search_path = ''
as $$
declare
  v_body_md text;
  v_config_id uuid;
  v_themes text[];
begin
  select body_md into v_body_md
  from public.interview_topics
  where id = p_topic_id
    and author_user_id = p_author_user_id
    and status = 'draft'
  for update;

  if not found then
    return 'not_updated';
  end if;

  select id, themes into v_config_id, v_themes
  from public.interview_configs
  where interview_topic_id = p_topic_id
  for update;

  if btrim(v_body_md) = ''
    or v_config_id is null
    or coalesce(cardinality(v_themes), 0) = 0
    or not exists (
      select 1
      from public.interview_questions
      where interview_config_id = v_config_id
    ) then
    return 'not_ready';
  end if;

  begin
    update public.interview_topics
    set
      status = 'open',
      opened_at = p_opened_at,
      closes_at = p_closes_at,
      author_display_name = p_author_display_name,
      author_role = p_author_role,
      author_faction_name = p_author_faction_name
    where id = p_topic_id;
  exception
    when unique_violation then
      return 'already_open';
  end;

  return 'opened';
end;
$$;

comment on function public.open_interview_topic(uuid, uuid, timestamptz, timestamptz, text, text, text) is
  '作成者の下書きの議題を、本文・テーマ・質問がそろっていることを確かめてからオープンする（opened / not_updated / not_ready / already_open を返す）';

-- 管理画面（Service Role）からのみ呼ぶ
revoke execute on function public.open_interview_topic(uuid, uuid, timestamptz, timestamptz, text, text, text) from public;
revoke execute on function public.open_interview_topic(uuid, uuid, timestamptz, timestamptz, text, text, text) from anon;
revoke execute on function public.open_interview_topic(uuid, uuid, timestamptz, timestamptz, text, text, text) from authenticated;
grant execute on function public.open_interview_topic(uuid, uuid, timestamptz, timestamptz, text, text, text) to service_role;
