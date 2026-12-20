import { shuffle, type Subject } from "./study";
import type { Quiz, QuizQuestion } from "./studyAI";

type SetInfo = Quiz & { subjects: Subject[]; topic: RegExp };

function question(skill: string, prompt: string, answer: string, others: [string, string, string],
                  hint: string, explanation: string): QuizQuestion {
  return { question: prompt, skill, choices: [answer, ...others], answer: 0, hint, explanation };
}

// Original, fully local sets. The course and upcoming work help choose a starting
// point. A student can always pick a different topic, even in a personal deck.
export const practiceSets: SetInfo[] = [
  { title: "Quadratics", subjects: ["math"], topic: /quadratic|parabola|vertex|factoring/i, note: "Find the vertex, the roots and the maximum.", questions: [
    question("Vertex form", "Where is the vertex of y = (x − 3)² + 2?", "(3, 2)", ["(−3, 2)", "(3, −2)", "(2, 3)"],
      "Which x makes the squared part zero?", "At x = 3, the square is zero. That leaves y = 2, the lowest point on the curve."),
    question("Factoring", "Where does y = x² − 5x + 6 cross the x-axis?", "2 and 3", ["−2 and −3", "1 and 6", "−1 and −6"],
      "Look for two numbers with product 6 and sum −5.", "Factor to get (x − 2)(x − 3). At a crossing y = 0, so either x − 2 or x − 3 must equal zero."),
    question("Modelling", "A ball’s height in metres is h = −5(t − 2)² + 21. What is its maximum height?", "21 m", ["2 m", "16 m", "1 m"],
      "The square is always at least zero. What happens when you multiply it by −5?", "The first term can only subtract from 21. At t = 2 seconds it is zero, so the ball reaches 21 metres."),
  ]},
  { title: "Poetry & imagery", subjects: ["english"], topic: /poem|poetry|metaphor|literary|imagery/i, note: "Spot the device and explain its effect.", questions: [
    question("Simile", "Which line uses a simile?", "The bus shook like a tin can.", ["The bus was a tin can.", "The bus groaned.", "The bus stopped at noon."],
      "Look for a comparison using ‘like’ or ‘as’.", "‘Like’ compares the rattling bus to a tin can. Saying the bus was a tin can would be a metaphor."),
    question("Personification", "What does ‘The deadline tapped its foot’ suggest?", "Time feels impatient.", ["The speaker is dancing.", "The deadline has passed.", "The work is finished."],
      "Imagine a person tapping their foot while waiting.", "The writer gives a deadline a human gesture. That gesture conveys pressure without saying how much time remains."),
    question("Evidence", "Which detail most strongly suggests a character is nervous?", "She folded the ticket into smaller and smaller squares.", ["She bought a train ticket.", "The train arrived on time.", "She chose a window seat."],
      "Look for a repeated physical action.", "Folding the paper repeatedly suggests restless movement. The other details tell us about the journey but give little evidence of emotion."),
  ]},
  { title: "Electric circuits", subjects: ["tech", "science", "computing"], topic: /circuit|resistan|voltage|electric/i, note: "Trace current and calculate resistance.", questions: [
    question("Parallel branches", "Two lamps are in parallel across an ideal battery. One is removed. What happens to the other?", "It stays equally bright.", ["It goes out.", "It gets twice as bright.", "Its voltage halves."],
      "Trace the path from one battery terminal through the remaining lamp and back.", "The second lamp still has its own closed path with the same voltage. Removing the other branch changes total current."),
    question("Ohm’s law", "A 6 V battery is connected across a 3 Ω resistor. What current flows?", "2 A", ["18 A", "0.5 A", "3 A"],
      "Rearrange V = IR to isolate I.", "Divide the voltage by the resistance. 6 V ÷ 3 Ω gives 2 A."),
    question("Series resistance", "A 2 Ω and a 4 Ω resistor are in series across 12 V. What is the voltage across the 4 Ω resistor?", "8 V", ["4 V", "6 V", "12 V"],
      "Find total resistance first, then the current through the entire circuit.", "Total resistance is 6 Ω, so 2 A flows through each resistor. The 4 Ω resistor drops 2 A × 4 Ω = 8 V."),
  ]},
  { title: "Logic & binary", subjects: ["computing", "tech"], topic: /binary|logic|boolean|computer|coding/i, note: "Decode bits and make decisions with logic gates.", questions: [
    question("Binary", "What is 1011 in binary worth in decimal?", "11", ["9", "13", "7"],
      "The place values from the left are 8, 4, 2 and 1.", "Add the places marked with a 1. That gives 8 + 2 + 1 = 11."),
    question("XOR", "Both inputs are 1. Which gate outputs 0?", "XOR", ["OR", "AND", "XNOR"],
      "Exclusive OR requires exactly one input to be on.", "Both inputs are on, so XOR returns 0. OR and AND both return 1, and XNOR returns 1 for equal inputs."),
    question("Boolean logic", "A door opens when A AND (B OR C) is true. Which inputs open it?", "A=1, B=0, C=1", ["A=0, B=1, C=1", "A=1, B=0, C=0", "A=0, B=0, C=1"],
      "A must be on. Then check the part inside the brackets.", "With A and C on, B OR C is true and so is the whole expression. A alone is insufficient."),
  ]},
  { title: "Cell biology", subjects: ["science", "health"], topic: /cell|biology|osmosis|organelle/i, note: "Connect cell structures to their functions.", questions: [
    question("Cell structure", "Which structure controls what enters and leaves an animal cell?", "Cell membrane", ["Cell wall", "Ribosome", "Nucleus"],
      "Think about the boundary around the cell.", "The cell membrane selectively allows substances to pass. Animal cells lack a cell wall."),
    question("Protein synthesis", "A cell needs to assemble amino acids into a protein. Which structure does this?", "Ribosome", ["Vacuole", "Cell membrane", "Chloroplast"],
      "Which structure reads messenger RNA?", "Ribosomes read the instructions in messenger RNA and join amino acids in sequence."),
    question("Osmosis", "An animal cell is placed in distilled water. Its membrane lets water through but traps dissolved salts inside. What happens first?", "Water enters the cell.", ["Water leaves the cell.", "Salt leaves the cell.", "There is no net movement."],
      "Which side has the lower concentration of dissolved salts?", "Water moves across the membrane toward the side with more dissolved solute. The net flow into the cell causes it to swell."),
  ]},
  { title: "French in context", subjects: ["french"], topic: /fran[cç]ais|french|passé/i, note: "Use context to pick the right verb and tense.", questions: [
    question("Time words", "« Nous avons joué hier. » When did they play?", "Yesterday", ["Tomorrow", "Today", "Next week"],
      "Focus on the last word.", "Hier means yesterday. Avons joué is the passé composé of jouer."),
    question("Agreement", "Complete the sentence. « Nous ___ au parc. »", "allons", ["allez", "vas", "vont"],
      "The subject includes the speaker and at least one other person.", "Nous takes allons. Allez goes with vous and vont goes with ils or elles."),
    question("Near future", "Which sentence means ‘I am going to finish my homework’?", "Je vais finir mes devoirs.", ["Je viens de finir mes devoirs.", "Je finis mes devoirs.", "J’ai fini mes devoirs."],
      "Use aller followed by the infinitive.", "Je vais + finir describes the near future. Je viens de finir means I just finished."),
  ]},
  { title: "Evaluating evidence", subjects: ["other", "history", "geography", "social", "careers", "english"], topic: /evidence|source|history|research/i, note: "Check sources before you trust a claim.", questions: [
    question("Primary sources", "Which is a primary source for a 1917 election campaign?", "A campaign poster printed in 1917", ["A modern podcast about the election", "A textbook chapter", "A recent biography of a candidate"],
      "Look for an object made during the campaign.", "A poster from the campaign directly shows how a candidate tried to persuade voters. It cannot tell us how all voters responded."),
    question("Corroboration", "Three news sites quote the same survey. How many independent surveys support their claim?", "One", ["Two", "Three", "Four"],
      "Trace each headline back to the people who gathered the data.", "All three reports rely on a single survey. Look for another independently collected dataset to check the finding."),
    question("Sampling bias", "A school polls only chess club members about starting a second chess club. What would improve the survey?", "Sample students across all grades and interests.", ["Ask the same members twice.", "Ask only the club captain.", "Count votes from one meeting."],
      "Who would be affected by the decision but is missing from the survey?", "A broader sample includes students who do not already play chess. Repeating the same narrow survey keeps the same bias."),
  ]},
];

export function suggestedSet(subject: Subject, title: string, course = "") {
  const choices = practiceSets.filter(s => s.subjects.includes(subject));
  return choices.find(s => s.topic.test(title)) ?? choices.find(s => s.topic.test(course)) ?? choices[0];
}

export function remix(questions: QuizQuestion[], random = Math.random): QuizQuestion[] {
  return questions.map(q => {
    const order = shuffle([0, 1, 2, 3], random);
    return { ...q, choices: order.map(i => q.choices[i]), answer: order.indexOf(q.answer) };
  });
}

// A second example tests the same skill without giving away the answer in
// the previous explanation. Only the built-in sets use these pairs.
const followUps = [
  question("Vertex form", "Where is the vertex of y = (x + 4)² − 1?", "(−4, −1)", ["(4, −1)", "(−4, 1)", "(−1, −4)"],
    "Set x + 4 equal to zero. What remains outside the square?", "At x = −4, the squared term vanishes and y is −1. The vertex is (−4, −1)."),
  question("Factoring", "What are the roots of x² + 3x − 10 = 0?", "−5 and 2", ["5 and −2", "−5 and −2", "−10 and 1"],
    "Find two numbers with sum 3 and product −10.", "The equation becomes (x + 5)(x − 2) = 0. One factor must be zero, so x is −5 or 2."),
  question("Modelling", "A diver’s height is h = −5(t − 1)² + 7 metres. When is the diver highest?", "After 1 second", ["After 7 seconds", "At takeoff", "After 2 seconds"],
    "This time you need the time coordinate of the vertex.", "When t = 1 the square is zero. At any other time the negative term makes the height less than 7 metres."),
  question("Simile", "Which line compares two things using a simile?", "The rink shone like a mirror.", ["The rink was a mirror.", "The rink called to me.", "I like the rink."],
    "‘Like’ can be a verb or a comparison. Which line compares two objects?", "The rink’s shine is compared to a mirror’s using ‘like’. In ‘I like the rink’, the word expresses a preference."),
  question("Personification", "What does ‘The last train sighed and pulled away’ give the train?", "A human expression of weariness", ["A comparison with another vehicle", "An exact departure time", "A louder engine"],
    "Which action might a tired person perform?", "A sigh suggests exhaustion or relief. Giving the train that human gesture is personification."),
  question("Evidence", "Which detail best supports the claim that a runner is determined?", "After finishing last, she was back at practice at dawn.", ["Her shoes were blue.", "Her brother took a photo.", "The race began at noon."],
    "Find an action that shows persistence after a setback.", "Showing up early after losing is evidence of persistence. Descriptions of the setting alone cannot support that claim."),
  question("Parallel branches", "Two lamps share a single series loop. What happens if you remove one lamp?", "The other lamp goes out.", ["The other lamp stays equally bright.", "The current doubles.", "The battery voltage doubles."],
    "How many complete paths are there after removal?", "There is only one path in a series loop. Removing a lamp opens that path, so current stops."),
  question("Ohm’s law", "A 4 Ω resistor carries 3 A. What voltage is across it?", "12 V", ["7 V", "1.33 V", "0.75 V"],
    "Use V = IR. Which values are already given?", "Multiplying 3 A by 4 Ω gives a voltage of 12 V."),
  question("Series resistance", "A 3 Ω and a 6 Ω resistor share 18 V in series. How much voltage is across the 3 Ω resistor?", "6 V", ["9 V", "12 V", "18 V"],
    "What fraction of the total resistance is 3 Ω?", "The total is 9 Ω. The smaller resistor gets one third of the voltage, or 6 V."),
  question("Binary", "Which four-bit binary number represents decimal 13?", "1101", ["1011", "1110", "1001"],
    "Break 13 into a sum of powers of two.", "13 is 8 + 4 + 1. The bits for 8, 4 and 1 are on, and the bit for 2 is off."),
  question("XOR", "Which gate outputs 1 for different input bits and 0 for equal bits?", "XOR", ["AND", "OR", "XNOR"],
    "Check the case where both inputs are 1.", "Exclusive OR requires exactly one input to be on. XNOR does the opposite."),
  question("Boolean logic", "An alarm uses (A OR B) AND C. When will it sound?", "A=0, B=1, C=1", ["A=1, B=1, C=0", "A=0, B=0, C=1", "A=1, B=0, C=0"],
    "C is required. What else must be true?", "C is on and at least one of A and B is on. Both parts of the AND are true."),
  question("Cell structure", "Which rigid structure supports a plant cell just outside its membrane?", "Cell wall", ["Nucleus", "Vacuole", "Ribosome"],
    "Animal cells lack this outer layer.", "The cell wall resists deformation and supports the plant cell. The membrane beneath it controls transport."),
  question("Protein synthesis", "What does a ribosome join together to make a protein?", "Amino acids", ["Fatty acids", "Water molecules", "Simple sugars"],
    "Think of the building blocks specified by messenger RNA.", "A ribosome reads messenger RNA and links amino acids into a chain that folds into a protein."),
  question("Osmosis", "A cell is placed in a solution saltier than its interior. Only water can cross. What happens?", "It loses water and shrinks.", ["It gains water and swells.", "Salt rushes in.", "Water stops moving completely."],
    "Compare the dissolved salt concentrations on either side.", "More water moves out than in because the solution outside has a higher solute concentration. The cell loses volume."),
  question("Time words", "« Elle revient demain. » When is she coming back?", "Tomorrow", ["Yesterday", "Tonight", "Today"],
    "The time is given by ‘demain’.", "Demain means tomorrow. A present-tense verb can describe a planned future action in French."),
  question("Agreement", "Complete the sentence. « Vous ___ au cinéma. »", "allez", ["allons", "vont", "vas"],
    "Match the present tense of aller to vous.", "Vous takes allez. Nous takes allons and tu takes vas."),
  question("Near future", "Which means ‘We are going to play’?", "Nous allons jouer.", ["Nous avons joué.", "Nous jouons.", "Nous venons de jouer."],
    "Find the present tense of aller followed by an infinitive.", "Nous allons + jouer describes the near future. Nous avons joué describes a past action."),
  question("Primary sources", "Which source gives a first-hand account of a school strike?", "A diary entry by a student who joined it", ["A later textbook summary", "A film review", "An encyclopedia overview"],
    "Who was actually present?", "A participant’s diary records their own experience. Check other sources to understand perspectives they may have missed."),
  question("Corroboration", "A report says bus delays doubled. What would independently check its claim?", "Compare bus arrival records for both periods.", ["Repost the report.", "Count how often it was shared.", "Find a quote copied from the report."],
    "Look for evidence gathered separately from the report.", "Arrival records let you compare delays directly. Shares and repeated quotes just repeat the original claim."),
  question("Sampling bias", "A poll on school lunches runs only in the cafeteria. Who is most likely missing?", "Students who eat elsewhere", ["Students waiting in the lunch line", "Students buying drinks", "Students eating in the cafeteria"],
    "Where would someone need to be to see the poll?", "Students who never use the cafeteria have little chance to answer. A school-wide poll could include their views."),
];

export function nextExamples(questions: QuizQuestion[]) {
  return questions.map(q => followUps.find(other => other.skill === q.skill) ?? q);
}
