import type { CourseContent } from "./types";

/** Each course is its own download. */
const CONTENT = import.meta.glob<{ content: CourseContent }>("./content/*.ts");

export const loadCourse = async (id: string): Promise<CourseContent> => (await CONTENT[`./content/${id}.ts`]()).content;
