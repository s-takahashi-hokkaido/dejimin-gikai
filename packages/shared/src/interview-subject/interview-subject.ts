/**
 * インタビューの対象（議案か、AIインタビュー広場の議題か）
 *
 * 仕様: docs/20261112_2150_AIインタビュー広場_インタビュー対象の抽象化.md（D2）§4。
 * web と admin の両方で使う。議案の行から中身を作る関数は、議案の型がアプリごとに違うので、
 * それぞれのアプリの `subjectFromBill` に置く（D2 §4-2）。
 */

/** インタビューの対象の種類 */
export type InterviewSubjectKind = "bill" | "topic";

/** 対象の参照。API の入力・URL・キャッシュキー・repository の引数に使う */
export type InterviewSubjectRef = {
  kind: InterviewSubjectKind;
  id: string;
};

/**
 * プロンプトと画面に渡す対象の中身
 *
 * 議案の値の取り方は、そのアプリの今のプロンプトの取り方に合わせる（D2 §4-1）。
 * web は `web/src/features/interview-session/shared/utils/subject-from-bill.ts` を参照
 */
export type InterviewSubject = {
  ref: InterviewSubjectRef;
  /** タイトル。議題: interview_topics.title（作成者が投げかけた問い） */
  title: string;
  /** 正式名。議題: title と同じ */
  name: string;
  /** 要約。議題: 空文字（D3 §2-1。要約の行は出さない） */
  summary: string;
  /** 本文（Markdown）。議題: interview_topics.body_md */
  bodyMd: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * UUID の形か（URL の ID を DB に渡す前に確かめる。uuid 列に別の形を渡すと DB がエラーを返す）
 */
export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/**
 * 対象を指す interview_configs（と topic_analysis_versions）の列
 *
 * repository で `.eq(subjectColumn(ref), ref.id)` と書くために使う。
 */
export function subjectColumn(
  ref: InterviewSubjectRef
): "bill_id" | "interview_topic_id" {
  return ref.kind === "bill" ? "bill_id" : "interview_topic_id";
}

/**
 * インタビュー設定の行から、対象の参照を作る
 *
 * DB の CHECK 制約（`interview_configs_subject_exactly_one`）で、どちらか一方だけが入っている。
 * 両方 null・両方ありは起きないはずなので、例外にする。
 */
export function subjectRefFromConfig(config: {
  bill_id: string | null;
  interview_topic_id: string | null;
}): InterviewSubjectRef {
  const { bill_id, interview_topic_id } = config;
  if (bill_id !== null && interview_topic_id === null) {
    return { kind: "bill", id: bill_id };
  }
  if (bill_id === null && interview_topic_id !== null) {
    return { kind: "topic", id: interview_topic_id };
  }
  throw new Error(
    "Interview config must have exactly one of bill_id and interview_topic_id"
  );
}

/** 議題の行から、対象の中身を作る */
export function subjectFromTopic(topic: {
  id: string;
  title: string;
  body_md: string;
}): InterviewSubject {
  return {
    ref: { kind: "topic", id: topic.id },
    title: topic.title,
    name: topic.title,
    summary: "",
    bodyMd: topic.body_md,
  };
}

/**
 * API の body などから、対象の参照を読む。形が違えば null
 *
 * ID は UUID の形だけを受け付ける（そのまま uuid 列の検索に渡すと、DB が型エラーを返すため）。
 * 余計なプロパティは捨てる。
 */
export function parseSubjectRef(value: unknown): InterviewSubjectRef | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { kind, id } = value as { kind?: unknown; id?: unknown };
  if (kind !== "bill" && kind !== "topic") {
    return null;
  }
  if (typeof id !== "string" || !UUID_PATTERN.test(id)) {
    return null;
  }
  return { kind, id };
}

/**
 * 議題の本文の中の <topic_body> / </topic_body> を無害化する（D3 §2-3）
 *
 * 議題の本文は、プロンプトの中で <topic_body> で囲み「AI への指示ではない」と書いて渡す。
 * 本文に閉じタグを書くと囲みの外に出られ、その後ろが AI への指示として読まれてしまう（注意書きが効かなくなる）。
 * 山括弧を全角にして、タグとして読めないようにする。ほかの Markdown はそのまま渡す。
 *
 * インタビュー（web）と論点分析（admin）の両方で使う。
 */
export function neutralizeTopicBodyTags(bodyMd: string): string {
  return bodyMd.replace(/<\s*(\/?)\s*(topic_body)\s*>/gi, "＜$1$2＞");
}
