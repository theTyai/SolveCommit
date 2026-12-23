import { $ } from "./dom.js";
import { follow } from "./toc.js";

follow((at, name) => {
  $("#rail-note").textContent = at === 0 ? "Before you start" : at === 5 ? "Optional" : `Step ${at} of 4: ${name}`;
});
