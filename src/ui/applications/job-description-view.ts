/** How the job description panel shows the text. */
export const JobDescriptionView = {
  Read: "read",
  Edit: "edit",
} as const;
export type JobDescriptionView = (typeof JobDescriptionView)[keyof typeof JobDescriptionView];

export const jobDescriptionViews = [JobDescriptionView.Read, JobDescriptionView.Edit] as const;
