# Glossary

This glossary defines the domain language used across Friction’s documentation, tests and code.

## Experiencing software

**Actor**

A person or AI agent interacting with software.

**System**

The software an **Actor** interacts with. Its boundaries depend on the scope of the **Investigation**.

**Interface**

A means through which an **Actor** interacts with a **System**. A system can expose multiple interfaces.

**Experience**

What it’s like for an **Actor** to interact with a **System**. Experience is individual, even when actors share the same goal. Experiences can overlap and occur independently of any **Investigation**.

**Context**

The circumstances surrounding an **Experience**, including the actor’s prior knowledge, available tools, permissions, and the state of the system.

**Friction**

Anything about an **Experience** that gets in an **Actor**’s way.

## Pursuing goals

**Goal**

What an **Actor** wants to accomplish. A goal can contribute to other goals.

**Instructions**

Guidance given to an **Actor** about how to pursue a **Goal**. Following an instruction can also be a **Success criterion**.

**Success criterion**

A condition used to determine whether a **Goal** has been accomplished.

**Action**

Something an **Actor** does while interacting with a **System**. An action can contribute to multiple goals.

**Outcome**

What happens as a result of an **Action**, whether intended or not.

**Feedback**

What a **System** communicates to an **Actor** about an **Action**. Feedback can be absent, incomplete, or inconsistent with the actual **Outcome**.

## Investigating experiences

**Investigation**

An effort to understand one or more **Experiences**, guided by a question or **Goal**. It can draw on direct observation, existing **Records**, new **Runs** or a combination of these.

**Scenario**

A description of a situation in which an **Actor** interacts with a **System**. It can specify a **Goal**, **Success criteria** and relevant aspects of the **Context**.

We can explore a scenario through **Runs** or recognize it in existing **Records**. The **Instructions** for exploring it and the criteria for recognizing it can vary. One experience can fit several scenarios.

**Run**

A single, deliberate execution of a **Scenario** as part of an **Investigation**. Examining an existing experience later does not turn it into a run. A run waits to start, runs, then finishes or is interrupted before it finishes, keeping its **Records** either way. Whether its **Actor** accomplished the **Goal** is a separate matter.

**Step**

One **Action** of an **Actor**, with any response the Actor received, as the **Records** of an **Experience** show it. The response is the **System**’s **Feedback** or, if the Action was blocked before reaching the System, word of that intervention. Steps are numbered from 1 in the order they happened, whether in a **Run** or an existing experience.

## Making sense of evidence

**Workspace**

A collection of **Sources** and their **Records** with a shared access boundary. A Workspace can span several projects or repositories.

**Source**

An identifiable origin of one or more **Records**, such as a coding agent’s session, a user interview or a **Run**. Within a **Workspace**, resuming a session and importing more Records extends its existing Source. Importing the same session into another Workspace creates an independent Source.

**Record**

Information captured about an **Experience**, such as a transcript, a tool response or a snapshot of system state. Each Record retains its link to its **Source** and preserves the captured material separately from Friction’s interpretation.

Friction can collect Records before an **Investigation** identifies the Experiences they shed light on. A single Record can inform our understanding of several Experiences, and Records from several Sources can illuminate one Experience.

**Observation**

Something directly observable in an **Experience** or verifiable from one or more **Records** without assuming an explanation. Its scope is limited to what was examined. An omission can be an observation when the available records are complete enough to establish it.

**Evidence**

Information that supports or challenges a **Claim**, **Finding** or **Hypothesis**. What counts as evidence depends on the **Claim** being examined. The same **Observation** can support one **Claim** and challenge another.

**Claim**

A specific assertion made as part of a **Finding** or **Analysis**, supported by **Evidence** from one or more **Records**.

**Analysis**

An examination of **Records**, **Observations** and other information to develop **Findings**, investigate **Hypotheses** or inform **Recommendations**. An investigation can include several analyses with different goals.

**Finding**

Something discovered during an **Investigation** that is worth bringing to someone’s attention. It can present one or more **Claims** about a single **Observation**, a recurring pattern or an interpretation, supported by **Evidence** from one or more investigations. For imported sessions, it keeps what the Records show apart from why that matters and what might help. A finding can reveal what helps an actor as well as what gets in their way.

**Hypothesis**

A proposed explanation or prediction that can be investigated through **Evidence**. A hypothesis can prompt an **Investigation**. Evaluating it can lead to a new **Finding**.

**Recommendation**

A suggested course of action informed by one or more **Findings**.

## Understanding change

**Change**

A modification that may affect how an **Actor** experiences a **System**.

**Baseline**

A reference point against which an **Experience** is compared.

**Comparison**

An examination of similarities and differences between **Experiences** or relative to a **Baseline**.

**Evaluation**

An assessment against one or more criteria. An evaluation can remain inconclusive and be revisited as new **Evidence** emerges.

**Improvement**

A change for the better in a particular aspect of an **Actor**’s **Experience**.

**Regression**

A change for the worse in a particular aspect of an **Actor**’s **Experience**.
