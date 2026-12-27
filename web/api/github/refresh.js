import { answer } from "../../lib/github-app.js";

export const POST = (request) => answer(request, "refresh");
export const OPTIONS = POST;
