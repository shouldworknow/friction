import { type ReactNode, useId } from "react";

import { finding } from "../../../styled-system/recipes";
import { Reading } from "../../components/layout/Layout.tsx";
import { Heading } from "../../components/text/Text.tsx";
import { Interpretation } from "../interpretation/Interpretation.tsx";
import { FindingFacts, type FindingFactsProps } from "./FindingFacts.tsx";

export interface FindingProps extends Omit<FindingFactsProps, "size" | "observations"> {
  /** How many Observations support the Finding. */
  observations: number;
  /** What was found, as a statement, such as "Agents plan against an end date the server quietly changed". */
  title: string;
  /** Where the Finding sits among the others, such as "Finding 1 of 8 · most pressing". */
  position?: string;
  /** What happened, as observed, citing the Evidence for each statement. */
  happened: ReactNode;
  /** Why it matters, which is Friction's interpretation. */
  matters: ReactNode;
  /** What might help, such as a Change to the System, which is Friction's interpretation too. */
  help: ReactNode;
  /** What follows, such as a table of the Finding in each Run or a `FindingSection`. */
  children?: ReactNode;
}

const styles = finding();

/**
 * A Finding that stands on its own, as the main content of its page: its
 * title and how widespread and well supported it is, then what happened, why
 * it matters and what might help. What happened is observed, citing its
 * Evidence; why it matters and what might help are Friction's interpretation.
 */
export function Finding({
  title,
  position,
  runs,
  strength,
  observations,
  happened,
  matters,
  help,
  children,
}: FindingProps) {
  const id = useId();
  return (
    <Reading as="article" aria-labelledby={id}>
      <div className={styles.root}>
        <header className={styles.header}>
          {position && <p className={styles.eyebrow}>{position}</p>}
          <Heading level={1} id={id}>
            {title}
          </Heading>
          <FindingFacts {...(runs && { runs })} strength={strength} observations={observations} />
        </header>
        <FindingSection heading="What happened">{happened}</FindingSection>
        <Interpretation heading="Why it matters" level={2}>
          {matters}
        </Interpretation>
        <Interpretation heading="What might help" level={2}>
          {help}
        </Interpretation>
        {children}
      </div>
    </Reading>
  );
}

export interface FindingSectionProps {
  /** What the section says about the Finding, such as "Possible explanations". */
  heading: string;
  children: ReactNode;
}

/**
 * A part of a Finding beyond its explanation, such as its possible
 * explanations. Its heading leads to it, without a landmark of its own.
 */
export function FindingSection({ heading, children }: FindingSectionProps) {
  return (
    <section className={styles.section}>
      <h2 className={styles.label}>{heading}</h2>
      {children}
    </section>
  );
}
