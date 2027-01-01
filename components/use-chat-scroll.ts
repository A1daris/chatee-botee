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
  inputRef,
}: {
  hasMessages: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLDivElement>(null);
  const [isQuestionHidden, setIsQuestionHidden] = useState(false);
  // False while the user has scrolled up to read earlier messages.
  const followRef = useRef(true);

  useEffect(() => {
    let lastScrollY = window.scrollY;

    function handleScroll() {
      const { scrollHeight, clientHeight } = document.documentElement;
      const isAtEnd = scrollHeight - window.scrollY - clientHeight < 10;
      // Only a move up stops following. New text also adds space below, but
      // the user didn't ask for that.
      if (isAtEnd) followRef.current = true;
      else if (window.scrollY < lastScrollY) followRef.current = false;
      lastScrollY = window.scrollY;
      checkQuestion();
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
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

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
    followEnd,
    showElement,
    showQuestion,
  };
}
