import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { AnswerForm } from "@/components/answer-form";

const getForm = (value: string) => (
  <AnswerForm
    inputRef={createRef()}
    label="Your answer"
    value={value}
    isBusy={false}
    canSend={value !== ""}
    onChange={vi.fn()}
    onSend={vi.fn()}
    onStop={vi.fn()}
  />
);

test.each([
  ["a restored message is read-only", "My message", true],
  ["an empty field can be used", "", false],
])("before the scripts have loaded, %s", (_name, value, isReadOnly) => {
  const container = document.createElement("div");
  document.body.append(container);
  container.innerHTML = renderToString(getForm(value));
  const field = () => screen.getByRole<HTMLTextAreaElement>("textbox");
  expect(field().readOnly).toBe(isReadOnly);

  render(getForm(value), { container, hydrate: true });
  expect(field().readOnly).toBe(false);
  expect(field().value).toBe(value);
});
