import "server-only";

import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { findVersionsBySubject } from "../repositories/topic-analysis-repository";

export async function getTopicAnalysisVersions(subject: InterviewSubjectRef) {
  return findVersionsBySubject(subject);
}
