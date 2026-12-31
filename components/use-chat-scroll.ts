import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { isTouchScreen } from "@/lib/touch-screen";

/**
 * Keeps the end of the chat in view while text arrives, unless the user has
 * scrolled up to read.
 */
export function useChatScroll({
  hasMessages,
  isWaiting,
  inputRef,
}: {
  hasMessages: boolean;
  /** True while new text or a score can still arrive. */
  isWaiting: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLDivElement>(null);
  const [isQuestionHidden, setIsQuestionHidden] = useState(false);
  // Safari on iOS draws the text cursor in the wrong place after a scroll if the
  // field is in a sticky form. So the form scrolls with the page while the
  // keyboard is open.
  const [isFormSticky, setIsFormSticky] = useState(true);
  // New text would push the form out of view while the user types.
  if (isWaiting && !isFormSticky) setIsFormSticky(true);
  // False while the user has scrolled up to read earlier messages.
  const followRef = useRef(true);

  useEffect(() => {
    const input = inputRef.current;
    let lastScrollY = window.scrollY;
    let blurTimer: number | undefined;

    function handleScroll() {
      const isAtEnd = isAtPageEnd();
      // Only a move up stops following. New text also adds space below, but
      // the user didn't ask for that.
      if (isAtEnd) followRef.current = true;
      else if (window.scrollY < lastScrollY) followRef.current = false;
      lastScrollY = window.scrollY;
      if (canReleaseForm(input)) setIsFormSticky(false);
      checkQuestion();
    }

    // In the middle of the chat, the sticky form would stay under the keyboard:
    // it moves along when Safari scrolls to show the field. So go to the end.
    function handleFocus() {
      if (isTouchScreen()) {
        window.scrollTo(0, document.documentElement.scrollHeight);
      }
      if (canReleaseForm(input)) setIsFormSticky(false);
    }

    // The form can move when it gets sticky again. A tap on Send also takes the
    // focus, so wait for its click. Otherwise the click would miss the button.
    function handleBlur() {
      window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        if (document.activeElement !== input) setIsFormSticky(true);
      }, 100);
    }

    function checkQuestion() {
      const bar = barRef.current;
      const question = questionRef.current;
      if (!bar || !question) return;
      setIsQuestionHidden(
        question.getBoundingClientRect().bottom <=
          bar.getBoundingClientRect().bottom,
      );
    }

    // After a refresh, the browser can scroll before this listener exists.
    checkQuestion();
    window.addEventListener("scroll", handleScroll, { passive: true });
    input?.addEventListener("focus", handleFocus);
    input?.addEventListener("blur", handleBlur);
    return () => {
      window.clearTimeout(blurTimer);
      window.removeEventListener("scroll", handleScroll);
      input?.removeEventListener("focus", handleFocus);
      input?.removeEventListener("blur", handleBlur);
    };
  }, [inputRef]);

  useEffect(() => {
    // The user can tap the field before the reply has ended.
    if (!isWaiting && canReleaseForm(inputRef.current)) setIsFormSticky(false);
  }, [isWaiting, inputRef]);

  // No dependencies: new text and a taller form both need a new position.
  useLayoutEffect(() => {
    // Before the first answer, a long question must stay at its start.
    if (!followRef.current || !hasMessages) return;
    // While the keyboard is open, Safari on iOS scrolls past the end of the page
    // and leaves a gap under the form.
    if (isTouchScreen() && document.activeElement === inputRef.current) return;
    window.scrollTo(0, document.documentElement.scrollHeight);
  });

  /** Stays at the end of the chat from now on. */
  function followEnd() {
    followRef.current = true;
  }

  /** Moves to an element of the chat and stays there. */
  function showElement(element: HTMLElement | null) {
    followRef.current = false;
    element?.scrollIntoView();
    // The button that was pressed can disappear, so move the focus too.
    element?.focus({ preventScroll: true });
  }

  function showQuestion() {
    followRef.current = false;
    window.scrollTo(0, 0);
    questionRef.current?.focus({ preventScroll: true });
  }

  return {
    barRef,
    questionRef,
    isQuestionHidden,
    isFormSticky,
    followEnd,
    showElement,
    showQuestion,
  };
}

/**
 * True if the user types with an on-screen keyboard at the end of the page. The
 * form has the same place there with and without sticky. Anywhere else it would
 * jump.
 */
function canReleaseForm(input: HTMLTextAreaElement | null) {
  const isTyping = input !== null && document.activeElement === input;
  return isTyping && isTouchScreen() && isAtPageEnd();
}

function isAtPageEnd() {
  const { scrollHeight, clientHeight } = document.documentElement;
  return scrollHeight - window.scrollY - clientHeight < 10;
}
