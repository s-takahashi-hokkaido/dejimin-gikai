import Image from "next/image";
import { formatEstimatedDuration } from "@/features/interview-config/shared/utils/format-estimated-duration";

/**
 * インタビューの説明ページ（LP）の節のうち、議案と議題（AIインタビュー広場）で同じもの
 */

/** 見出しの下に並べる、インタビューの特徴（アイコンと文） */
export type InterviewFeature = {
  iconSrc: string;
  iconSize: { w: number; h: number };
  text: string;
};

export function InterviewFeatureList({
  features,
}: {
  features: InterviewFeature[];
}) {
  return (
    <div className="flex flex-col gap-4 w-full max-w-[334px] pl-4">
      {features.map((feature) => (
        <div key={feature.text} className="flex items-center gap-4">
          <div className="flex-shrink-0 w-[54px] h-[54px] bg-white rounded-[30px] flex items-center justify-center">
            <Image
              src={feature.iconSrc}
              alt=""
              width={feature.iconSize.w}
              height={feature.iconSize.h}
            />
          </div>
          <span className="text-[15px] font-medium text-black leading-[1.73] whitespace-pre-line">
            {feature.text}
          </span>
        </div>
      ))}
    </div>
  );
}

export function InterviewDurationSection({
  estimatedDuration,
}: {
  estimatedDuration: number | null;
}) {
  const durationText = formatEstimatedDuration(estimatedDuration);

  if (!durationText) {
    return null;
  }

  return (
    <div className="w-full max-w-[370px] mx-auto bg-white rounded-2xl p-6 space-y-2">
      <h2 className="text-[22px] font-bold text-black leading-[1.64]">
        予定時間
      </h2>
      <p className="text-[22px] font-bold text-primary-accent leading-[1.64]">
        {durationText}
      </p>
    </div>
  );
}

export function InterviewThemesSection({
  themes,
}: {
  themes: string[] | null | undefined;
}) {
  if (!themes || themes.length === 0) {
    return null;
  }

  return (
    <div className="w-full max-w-[370px] mx-auto bg-white rounded-2xl p-6 space-y-4">
      <h2 className="text-[22px] font-bold text-black leading-[1.64]">
        質問テーマ
      </h2>
      <div className="flex flex-col gap-3">
        {themes.map((theme) => (
          <div key={theme} className="flex gap-2">
            <div className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center">
              <Image
                src="/icons/check-icon.svg"
                alt=""
                width={24}
                height={24}
                className="object-contain mt-2"
              />
            </div>
            <span className="text-[15px] font-normal text-black leading-[1.87]">
              {theme}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
