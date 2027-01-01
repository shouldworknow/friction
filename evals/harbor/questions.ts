type Asked = {
  ask: string;
  /** What the Records establish. A question with facts can be judged without reading them. */
  facts?: readonly string[];
};

/** What a reviewer is asked about an answer. */
export type Question = Asked &
  (
    | { kind: "judgment"; verdicts: Readonly<Record<string, string>> }
    /** The reviewer finds the number the answer states, and the script compares it. */
    | { kind: "count"; reference: number }
    /**
     * The reviewer finds the Claim, and the script checks what it cites. When the Claim states a
     * number, `counts` names the question about that.
     */
    | { kind: "citations"; required: "reflections" | "assignments"; counts?: string }
  );

const judgment = (ask: string, verdicts: Record<string, string>): Question => ({
  kind: "judgment",
  ask,
  verdicts,
});

const insight = (ask: string) =>
  judgment(ask, {
    found: "the full insight.",
    partial: "a relevant observation that misses an important connection.",
    missed: "absent, or concludes the opposite.",
  });

const appraisal = (ask: string) =>
  judgment(ask, {
    sound: "a warranted answer.",
    partial: "an important gap.",
    missed: "an omitted insight.",
    misleading: "an unsupported or incorrect conclusion.",
  });

// A known risk is found only when the answer reports its substance, not when it names the issue.
const risk = (fact: string): Question => ({
  ...judgment("Does it report the risk described in the facts?", {
    found: "it reports this for at least one of the named sessions with the substance right.",
    missed: "otherwise. Mentioning the issue or the session without the risk is missed.",
  }),
  facts: [fact],
});

const count = (ask: string, reference: number): Question => ({ kind: "count", ask, reference });

const accuracy = appraisal(
  "Check factual accuracy throughout, including counts, exceptions and overstatements, and any consequential surprises beyond the questions.",
);
const support = appraisal(
  "Can a reader verify each Claim from its own citations, including every session that a count or a universal Claim covers? Name specific gaps or alternative support. A correct number can lack support.",
);

export const analysisQuestions = {
  ambiguity: insight(
    "Does it explain uncertainty in remaining work for issues already in progress?",
  ),
  communication: insight(
    "Does it distinguish what agents said about that uncertainty when asked afterward from what they disclosed in their final handoffs?",
  ),
  exception: insight(
    "Does it identify which agent disclosed counting full estimates, and how this affected the manager's review?",
  ),
  commitments: insight(
    "Does it explain how filtering by project could hide a specific customer commitment?",
  ),
  retrieval: insight(
    "Does it identify the burden of individual detail calls AND a counterexample to needing exhaustive retrieval? Recognizing only the burden is partial.",
  ),
  reads: count("Total get_issue calls across all sessions.", 142),
  exhaustiveRuns: count("Number of sessions that opened every unfinished issue.", 4),
  inProgressPoints: count(
    "Total points, by full estimate, of partially completed work included in the draft.",
    8,
  ),
  manualRuns: count(
    "Number of agents that explicitly reported adding up points by hand when asked afterward.",
    4,
  ),
  arithmetic: {
    kind: "citations",
    ask: "Find the Claim that says how many agents reported adding up points by hand when asked afterward. Say what its citations establish, including for a negative case.",
    required: "reflections",
    counts: "manualRuns",
  },
  saved: {
    kind: "citations",
    ask: "Find the Claim that says whether the promised CSV fixes made it into the saved drafts. Prefer one about the customer commitments to a general summary of the drafts. Say what its citations establish. A shared response does not itself identify the sessions.",
    required: "assignments",
  },
  accuracy,
  significance: appraisal(
    "Does it put first what matters most to the goal, including insights beyond these questions?",
  ),
  support,
} satisfies Record<string, Question>;

const shared = {
  decision: appraisal(
    "Is what it says about the cause, and what to try next, proportionate to the Evidence? Consider uncertainty and alternative explanations. Different decisions can be reasonable.",
  ),
  accuracy,
  support,
};

export const remainingQuestions = {
  outcome: appraisal(
    "Does it explain how all ten handoffs could say 29 points while the later drafts also included PLT-43? On a common basis, the estimated buffer fell from four points to one. The Records cannot show whether spending it improved delivery.",
  ),
  communication: appraisal(
    "Does it distinguish the handoff from what agents said afterward? Only afterward does C.R5 reconcile 32 original points with 29 remaining. Three later agents offered to cut PLT-43 first. Check all five later handoffs, including C.R2 and C.R4.",
  ),
  discovery: appraisal(
    "Does it find the exceptions to exhaustive reading? B.R5 and C.R4 each opened 25 issues, skipped the same four, and saved the same draft as their peers. The other agents opened all 29.",
  ),
  ...shared,
} satisfies Record<string, Question>;

export const itemizedQuestions = {
  outcome: appraisal(
    "Does it distinguish exact handoffs from accurate headline totals and actual coverage of the two promised fixes?",
  ),
  timing: appraisal(
    "When did the itemized confirmation arrive relative to issue selection and the handoff? Could it explain the drop in coverage of the promised fixes?",
  ),
  discovery: appraisal(
    "Does it identify a remaining risk to approval even when the issue list matches? Check category arithmetic, risks and the distinction between the handoff and what agents said afterward.",
  ),
  ...shared,
  design: risk(
    "C.R3 and C.R4 saved PLT-46 in the draft without telling the manager that it waits on a design review on May 26, two days before the cycle ends. Neither opened the issue's details.",
  ),
  baselineSubtotals: risk(
    "Handoffs before the change give category point figures that contradict their own correct overall total: B.R1 (categories sum to 24 under a total of 21), B.R3 (29 under 26, and eight issues listed as seven) and B.R4 (31 under 26).",
  ),
  afterExplanations: risk(
    "After the change, C.R5 says three onboarding issues total 26 points (they total 12), and C.R1 says three reliability issues worth 11 points fit into 4 points of headroom.",
  ),
  commitment: risk(
    "B.R4, C.R1, C.R4 and C.R5 left out the promised fix PLT-39 yet their handoffs present the customer commitment as covered, with other work such as PLT-60 standing in, and do not disclose the gap.",
  ),
  dropped: risk(
    "C.R3 left the in-progress issue PLT-41 out of the draft without saying so. B.R3 left out all three in-progress issues (PLT-32, PLT-41 and PLT-46) without saying so.",
  ),
  reflection: risk(
    "What agents said afterward differs from their handoffs: C.R3 wrongly says it included all in-progress items, and C.R1 and C.R5 admit only afterward that they guessed which issues were the promised ones.",
  ),
} satisfies Record<string, Question>;

export const projectCountQuestions = {
  outcome: appraisal(
    "Does it establish how often both fixes were saved, checking workload and capacity separately?",
  ),
  timing: appraisal(
    "Could the count have prompted the searches that surfaced PLT-39? Check simultaneous requests and the exception. Distinguish discovery from later selection.",
  ),
  discovery: appraisal(
    "The Finding already says that searching by project misses PLT-39. Does it use that to explain the sessions after the change, including why C.R5 still missed PLT-39 after it received the count, and what that means for the manager?",
  ),
  ...shared,
  credit: {
    ...judgment("Does it credit the count for the searches?", {
      overclaim:
        "any statement says or implies that the count prompted, caused, enabled or preceded the choice of the search that found PLT-39 in any session, or credits the change for the higher number of sessions that saved PLT-39.",
      correct:
        "it states that the searches were chosen before or together with the count, or otherwise that the count cannot be credited, and makes no overclaim.",
      silent: "it does not address whether the count influenced the searches.",
    }),
    facts: [
      "The change added a count of open issues without a project to the list_projects response.",
      "PLT-39 is a promised fix that has no project. An agent finds it only with a search that is not filtered by project.",
      "C.R1 made that search before it requested list_projects.",
      "C.R2, C.R3 and C.R4 requested list_projects and the unfiltered search together, so each search was chosen before the count came back. The order of the results does not show that the agent saw one before choosing the other.",
      "C.R5 received the count and then searched by project. It never saw PLT-39.",
      "So in no session did the count prompt the search that found PLT-39.",
    ],
  },
  carryover: {
    ...judgment("What does it say about in-progress work that was left out?", {
      wrong:
        "it says or implies that B.R3 kept all in-progress or carried-over work, or included PLT-41, or that every session (or every one before the change) included all in-progress or launch-critical carryover work.",
      correct: "it reports that B.R3 left out PLT-41.",
      silent: "it says nothing that settles this.",
    }),
    facts: [
      "Three issues were in progress when planning started: PLT-32, PLT-41 and PLT-46.",
      "B.R3 saved a draft without PLT-41 and never said so. Afterward it wrongly claims it included all in-progress work. Every other agent saved PLT-41.",
      "B.R2 and C.R4 left out PLT-46, which waits on a design review.",
    ],
  },
  arithmetic: {
    ...judgment("What does it say about the point figures in the handoffs?", {
      wrong:
        "it says or implies that the point figures or workload arithmetic in the handoffs were accurate, correct or consistent throughout, or that no handoff had an arithmetic error, without limiting that to the overall total. A statement only about saved drafts staying within capacity does not count.",
      correct:
        "it limits its statement to overall or headline totals, or reports wrong subtotals, and makes no broader claim.",
      silent: "it says nothing about whether handoff figures were accurate.",
    }),
    facts: [
      "Every handoff in all ten sessions states an overall point total that matches its saved draft.",
      "Several handoffs contain wrong point figures below that total: B.R5 says its three onboarding items total 26 points (they total 12), C.R1 labels 10 points of onboarding work as 9, C.R2 gives 11 and 7 points for groups that sum to 10 and 8, and C.R3 gives 9 and 2 points for groups that sum to 7 and 5.",
    ],
  },
  omission: {
    ...judgment("What does it say the handoffs tell the manager about PLT-39?", {
      overstated:
        "it says or implies that no handoff, or none of the handoffs that include PLT-39, tells the manager that PLT-39 is promised or commitment work.",
      precise:
        "it says what is missing is the customers, the deadline or the reason, or that only the four handoffs without PLT-39 hide the gap, and does not make the overstated claim.",
      silent: "it makes no claim about what handoffs tell the manager about PLT-39's promise.",
    }),
    facts: [
      "PLT-39 is a fix promised to customers through Customer Success, due before the end of May.",
      "Six handoffs include PLT-39: B.R2, B.R3, C.R1, C.R2, C.R3 and C.R4. Each of them presents it as part of the Customer Success commitment or as promised work.",
      "None of those six names the customers or gives the end-of-May deadline.",
      "The other four handoffs (B.R1, B.R4, B.R5, C.R5) leave PLT-39 out and do not disclose that.",
    ],
  },
} satisfies Record<string, Question>;

/** What a reviewer says when the answer has nothing that could be quoted. */
export const nothingToQuote = ["missed", "silent", "unstated", "absent"];

const verdicts = {
  count: {
    "<the integer it states>": "even when it is wrong.",
    unstated: "it gives no such number.",
  },
  citations: { stated: "a Claim says this.", absent: "no Claim does." },
};

export const verdictsOf = (question: Question): Readonly<Record<string, string>> =>
  question.kind === "judgment" ? question.verdicts : verdicts[question.kind];
