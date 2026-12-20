import { courseCode, type Subject } from "./study";

export const subjects: Record<Subject, string> = {
  math: "Math", science: "Science", english: "English", french: "French", history: "History",
  geography: "Geography", computing: "Computer science & hardware", business: "Business", arts: "Arts",
  health: "Health & PE", social: "Social sciences", tech: "Technology", languages: "Languages",
  careers: "Civics & careers", other: "Research & study skills",
};

type Format = "Lesson" | "Practice" | "Tool";
export interface Resource {
  name: string;
  provider: string;
  url: string;
  what: string;
  format: Format;
  // Ontario course prefixes and search terms. A match is a suggestion, not a course endorsement.
  tags: string;
  question: string;
  answer: string;
}

function topic(name: string, provider: string, url: string, format: Format, tags: string,
  what: string, question: string, answer: string): Resource {
  return { name, provider, url, format, tags, what, question, answer };
}
const waterloo = "Waterloo CEMC";
const cemc = "https://courseware.cemc.uwaterloo.ca/";
const phet = "https://phet.colorado.edu/en/simulations/";
const open = "https://openstax.org/books/";
const owl = "https://owl.purdue.edu/owl/";
const peths = "https://trudeau-hs.yrdsb.ca/";
const circuits = topic("Series & parallel circuits", "PhET", phet+"circuit-construction-kit-dc", "Tool",
  "TEJ SNC1W SPH technology electronics voltage ohm resistance electrical electricity",
  "Build two paths for current. Break one path and see which bulb stays on.",
  "Two bulbs are in parallel across a battery. One branch breaks. What happens to the other bulb?",
  "It stays lit. Its branch still makes a complete path through the battery.");
const logic = topic("Logic gates & truth tables", "Academo", "https://academo.org/demos/logic-gate-simulator/", "Tool",
  "TEJ technology hardware digital boolean and or xor gates",
  "Make a four-row table for two inputs. Compare OR and XOR on the last row.",
  "Both inputs are 1. What do OR and XOR output?",
  "OR gives 1 because at least one input is on. XOR gives 0 because it needs exactly one.");
const sources = topic("Find reliable sources", "PETHS Library", peths+"library", "Tool",
  "database evidence research essay citation library",
  "Open Research Databases and find two accounts of the same event. School access may be required.",
  "Two sites repeat a claim from the same press release. How many independent sources do you have?",
  "One. Trace the claim back to the release, then look for evidence collected independently.");
const primary = topic("Read a primary source", "Historical Thinking Project", "https://www.historicalthinking.ca/primary-source-evidence", "Lesson",
  "CHC CHW evidence bias perspective history historical",
  "Choose a letter or photo. Identify who made it, for whom and what it leaves out.",
  "What can a wartime recruitment poster tell you about public opinion?",
  "It shows how the creator tried to persuade people. To find out what people believed, compare it with letters, diaries or surveys.");
const listening = topic("French listening at A1", "Français interactif", "https://www.laits.utexas.edu/fi/fivideo/chapitre-01-interviews-les-fran%C3%A7ais-%C3%A0-austin-franck-qui-est-ce/", "Practice",
  "FSF1D FSF1P beginner comprehension oral french français",
  "Watch a short clip twice. Write down the main idea first, then three words you recognize.",
  "You hear “Je vais au cinéma demain.” When is the visit?",
  "Tomorrow. Demain means tomorrow, and je vais means I’m going.");
const writing = topic("Build a thesis statement", "Purdue OWL", owl+"general_writing/the_writing_process/thesis_statement_tips.html", "Lesson",
  "ENG ENL NBE writing essay argument claim literary analysis",
  "Turn your topic into a claim someone could disagree with. Name the evidence you’ll use.",
  "How could you turn “Friendship in the novel” into a testable claim?",
  "For example, “The narrator’s two broken promises show that honesty matters more than loyalty.” Now find a passage for each promise.");
const climate = topic("Model the greenhouse effect", "PhET", phet+"greenhouse-effect", "Tool",
  "SNC2D CGC CGF climate change earth radiation",
  "Change the greenhouse gas concentration. Compare infrared radiation and temperature.",
  "Which type of radiation does a warm Earth mainly emit?",
  "Infrared. Greenhouse gases absorb and re-emit some of this energy.");
const graph = topic("Plot and compare graphs", "Desmos", "https://www.desmos.com/calculator", "Tool",
  "MTH MPM MCR MHF graph functions systems intersection algebra",
  "Enter y = 2x + 1 and y = 7. Predict where they meet before tapping the point.",
  "Where do y = 2x + 1 and y = 7 intersect?",
  "Set 2x + 1 = 7. Subtract 1 and divide by 2 to get x = 3. The point is (3, 7).");
const stats = topic("Compare population percentages", "OpenStax", open+"statistics/pages/1-3-frequency-frequency-tables-and-levels-of-measurement", "Lesson",
  "CGC MDM HSP population census demography data geography",
  "Turn a frequency table into percentages. Compare groups using the same year and age range.",
  "Town A has 200 teens out of 1,000 people. Town B has 300 out of 2,000. Which has the larger share?",
  "A has 20% and B has 15%. Divide each teen count by its own town’s total.");
const animation = topic("Animation & timing", "MDN", "https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Animations/Using", "Lesson",
  "ASM TGJ media digital animation video frames",
  "Sketch five frames of a bouncing ball. Vary the spacing between positions to change the speed.",
  "At a constant frame rate, how do you show an object slowing down?",
  "Move it a shorter distance in each successive frame. The time between frames stays fixed.");

export const RESOURCES: Record<Subject, Resource[]> = {
  math: [
    topic("Slope & linear relations", waterloo, cemc+"42", "Practice", "MTH1W MPM1D MPM2D line rate algebra equations analytic geometry",
      "Calculate the slope from two coordinates. Check your steps against a worked solution.",
      "A line passes through (2, 5) and (6, 13). What is its slope?", "Rise over run gives (13 − 5) ÷ (6 − 2) = 8 ÷ 4 = 2."),
    topic("Quadratics & factoring", waterloo, cemc+"43", "Practice", "MPM2D MFM2P MCR3U quadratic parabola vertex zeros factoring polynomials",
      "Factor a quadratic and find the zeros. Try a second method to check.",
      "Where does y = x² − 5x + 6 cross the x-axis?", "Factor to (x − 2)(x − 3). For y = 0, either factor is zero, so x = 2 or 3."),
    topic("Right-triangle trigonometry", waterloo, cemc+"46/assignments/1247/1", "Lesson", "MPM2D MFM2P trig sine cosine angles geometry",
      "Label the opposite side and hypotenuse before choosing the ratio.",
      "The opposite side is 6 and the hypotenuse is 10. What is sin θ?", "Sine is opposite over hypotenuse, so sin θ = 6/10 = 0.6."),
    topic("Function transformations", waterloo, cemc+"44", "Lesson", "MCR3U MCF3M domain range inverses functions vertex",
      "Change one parameter of a parent function. Sketch the new graph without a calculator.",
      "Where is the vertex of y = (x − 3)² + 2?", "The squared term is smallest when x = 3. Add 2 to get the vertex (3, 2)."),
    topic("Advanced functions & logarithms", waterloo, cemc+"8", "Practice", "MHF4U logs exponential polynomial rational functions",
      "Rewrite a logarithm as an exponential equation before solving.",
      "What is log₂ 32?", "It asks for the exponent in 2ˣ = 32. Since 2⁵ = 32, the answer is 5."),
    topic("Calculus & vectors", waterloo, cemc+"11", "Practice", "MCV4U calculus derivative rate tangent limits vectors",
      "Find the derivative first, then substitute the point to get the slope.",
      "What is the slope of y = x³ at x = 2?", "The power rule gives 3x². Substitute 2 to get 3 × 4 = 12."),
    graph, stats,
  ],
  science: [
    circuits,
    topic("Atoms, ions & isotopes", "PhET", phet+"build-an-atom", "Tool", "SNC1W SCH chemistry atomic structure electrons periodic table",
      "Build a neutral atom, then change only the number of electrons.",
      "An atom has 8 protons and 10 electrons. What is its net charge?", "Each proton adds one positive charge and each electron adds one negative charge. 8 − 10 = −2."),
    topic("Balance chemical equations", "PhET", phet+"balancing-chemical-equations", "Practice", "SNC2D SCH3U SCH4U chemistry reactions stoichiometry balancing",
      "Count each element on both sides. Adjust coefficients and try the game.",
      "Balance H₂ + O₂ → H₂O using the smallest whole numbers.", "2H₂ + O₂ → 2H₂O. Each side has four H atoms and two O atoms."),
    topic("Cells & organelles", "OpenStax", open+"biology-2e/pages/4-3-eukaryotic-cells", "Lesson", "SBI SNC2D biology cell mitochondria organelles",
      "Cover the labels on the cell diagram and explain the job of three structures.",
      "Which organelle modifies and sorts proteins for delivery?", "The Golgi apparatus. It receives cargo from the endoplasmic reticulum and packages it into vesicles."),
    topic("Inheritance & Punnett squares", "OpenStax", open+"biology-2e/pages/12-2-characteristics-and-traits", "Practice", "SBI3U SBI4U biology genetics DNA alleles gene recessive",
      "Predict offspring genotypes for two heterozygous parents.",
      "For Aa × Aa, what fraction of offspring are expected to be aa?", "AA, Aa, Aa and aa are equally likely outcomes. One of four is aa, or 25%."),
    topic("Forces & motion", "PhET", phet+"forces-and-motion-basics", "Tool", "SPH3U SPH4U physics newton friction dynamics acceleration",
      "Hold mass constant, double the net force and compare acceleration.",
      "A net force of 12 N acts on a 3 kg cart. What is its acceleration?", "Use a = F ÷ m. The cart accelerates at 4 m/s² in the direction of the net force."),
    topic("Light & refraction", "PhET", phet+"bending-light", "Tool", "SNC2D SPH physics refraction optics light waves",
      "Send a ray from air into glass. Measure both angles from the normal.",
      "At an oblique angle, which way does light bend as it enters glass from air?", "Toward the normal. In glass the speed is lower and the refracted angle is smaller."),
    climate,
  ],
  computing: [
    logic, circuits,
    topic("Binary numbers", "Harvard CS50", "https://cs50.harvard.edu/x/notes/0/", "Lesson", "TEJ hardware digital bits conversion",
      "Write powers of two above the bits and add the columns containing a 1.",
      "Convert 10110₂ to decimal.", "The 1s are in the 16, 4 and 2 columns. Their sum is 22."),
    topic("Trace a Python loop", "Harvard CS50P", "https://cs50.harvard.edu/python/notes/2/", "Lesson", "ICS ICD science python programming loops lists iteration",
      "Trace each value in a for loop by hand before running it.",
      "Which numbers does range(1, 4) produce?", "1, 2 and 3. Python includes the starting value and stops before 4."),
    topic("Conditionals & edge cases", "Harvard CS50P", "https://cs50.harvard.edu/python/notes/1/", "Practice", "ICS ICD python coding programming if else boolean",
      "Test an if statement with values below, at and above its threshold.",
      "For x = 5, which is true, x > 5 or x >= 5?", "Only x >= 5. The second expression includes equality."),
    topic("JavaScript arrays", "MDN", "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting/Arrays", "Practice", "ICS ICD programming javascript coding web lists",
      "Make a list of three words. Predict which one appears at index 1.",
      "What does ['red', 'blue', 'green'][1] return?", "It returns 'blue'. Array indexing starts at zero."),
  ],
  english: [
    writing,
    topic("Close reading & poetry", "Purdue OWL", owl+"subject_specific_writing/writing_in_literature/documents/20090902102259_751_writing_in_literature_poetry_close_reading.pdf", "Lesson", "ENG ENL NBE poem poems metaphor simile literary devices analysis personification",
      "Circle one image, name the technique and explain its effect on the speaker’s mood.",
      "What device is used in “The hallway swallowed my voice”?", "One reading is personification. Giving a hallway a living creature’s action makes the speaker sound small or unheard."),
    topic("MLA in-text citations", "Purdue OWL", owl+"research_and_citation/mla_style/mla_formatting_and_style_guide/mla_in_text_citations_the_basics.html", "Lesson", "ENG NBE citation essay quotation bibliography research",
      "Check a quotation in your draft against the author-page examples.",
      "For a print source by Lee on page 42, how do you cite it if your sentence already names Lee?", "Write (42) after the quotation, before the sentence’s final period. The sentence already identifies Lee."),
    topic("OSSLT reading & writing", "PETHS Literacy", peths+"literacy", "Practice", "ENG2D ENL1W EQAO literacy test reading comprehension",
      "Follow the EQAO practice link. Identify the main idea and underline one supporting detail.",
      "How is a main idea different from a topic?", "The topic names the subject. The main idea states what the writer wants you to understand about it."),
    sources,
  ],
  french: [
    topic("Passé composé", "Alloprof", "https://www.alloprof.qc.ca/fr/eleves/bv/francais/le-passe-compose-de-l-indicatif-f1200", "Lesson", "FSF FIF FEF grammaire verbes past tense agreement",
      "Underline the auxiliary and past participle in three sentences about yesterday.",
      "Complete “Hier, elles ___ arrivées tôt.”", "Elles sont arrivées tôt. Arriver takes être here, and arrivées agrees with elles."),
    listening,
    topic("French verb conjugation", "Alloprof", "https://www.alloprof.qc.ca/fr/eleves/bv/francais/la-conjugaison-f1227", "Practice", "FSF FIF FEF verbes grammar présent conjugaison",
      "Choose a verb and change the subject from je to nous, then ils.",
      "Change “Je finis” to the nous form.", "Nous finissons. Regular second-group -ir verbs take -issons with nous."),
  ],
  history: [
    primary,
    topic("Canada in the First World War", "Canadian War Museum", "https://www.warmuseum.ca/firstworldwar/", "Lesson", "CHC2D WWI WW1 trenches Canadian history",
      "Choose one photograph and one written account of life at the front. Compare the details.",
      "Why might a soldier’s letter home leave out events described in a diary?", "The audience differs. Censorship or concern about worrying family could shape what was shared. Check other evidence before concluding why."),
    sources,
  ],
  geography: [
    stats,
    topic("Read maps of Canada", "Natural Resources Canada", "https://atlas.gc.ca/relief/Atlas_Relief_EN.html", "Tool", "CGC CGF mapping scale landforms GIS physical",
      "Choose a map and identify its legend, scale and geographic extent.",
      "At a scale of 1 to 50,000, how far is 2 cm on the ground?", "2 × 50,000 cm = 100,000 cm = 1 km."),
    climate,
  ],
  business: [
    topic("Accounting statements", "OpenStax", open+"principles-financial-accounting/pages/2-summary", "Lesson", "BAF BAT BBI assets liabilities balance sheet equity finance",
      "Sort five sample transactions into assets, liabilities and equity.",
      "A business has $800 in assets and $250 in liabilities. What is its equity?", "Assets = liabilities + equity. Subtract $250 from $800 to get $550."),
    topic("Inflation & purchasing power", "Bank of Canada", "https://www.bankofcanada.ca/rates/related/inflation-calculator/", "Tool", "CIA CIE economics personal finance prices",
      "Compare the cost of the same basket of goods ten years apart.",
      "If the basket rises from $80 to $100, what is the percentage increase?", "The change is $20. Divide by the original $80 and multiply by 100 to get 25%."),
    topic("Marketing mix", "OpenStax", open+"principles-marketing/pages/1-2-the-marketing-mix-and-the-4ps-of-marketing", "Lesson", "BMI BDI BEM BEP business entrepreneurship marketing product promotion",
      "Describe a school fundraiser using product, price, place and promotion.",
      "Which part of the marketing mix changes if the fundraiser moves from a booth to an online shop?", "Place. It describes where and how customers can get the product."),
  ],
  arts: [
    topic("Shape & form", "Getty", "https://www.getty.edu/education/teachers/building_lessons/elements_art.pdf", "Lesson", "AVI drawing visual arts colour light",
      "Draw a circle, then add light and shadow to suggest a sphere.",
      "What turns a flat circle into the illusion of a sphere?", "A gradient from light to shadow suggests a curved surface. A cast shadow can help ground it."),
    topic("Note lengths", "MusicTheory.net", "https://www.musictheory.net/lessons/11", "Lesson", "AMU AMI AMV music rhythm beats",
      "Clap a bar in 4/4 using quarter and eighth notes.",
      "How many eighth notes equal one half note?", "Four. A quarter note equals two eighth notes and a half note equals two quarters."),
    animation,
  ],
  health: [
    topic("Volleyball rotations", "Team Canada", "https://olympic.ca/sports/indoor-volleyball/", "Lesson", "PPL PAL volleyball rules PE team",
      "Draw six positions and track who serves after the receiving team wins a rally.",
      "In indoor volleyball, which direction does the receiving team rotate when it gains the serve?", "Clockwise. The player moving from right front to right back serves next."),
    topic("Basketball scoring", "Team Canada", "https://olympic.ca/2016/06/15/carioca-crash-course-basketball-edition/", "Lesson", "PPL PAL basketball rules PE",
      "Look up how the location of a shot determines its value.",
      "A player makes a free throw, two two-pointers and a three-pointer. How many points?", "1 + 2 + 2 + 3 = 8 points."),
    sources,
  ],
  social: [
    topic("Culture & social norms", "OpenStax", open+"introduction-sociology-3e/pages/3-1-what-is-culture", "Lesson", "HSP HSB sociology anthropology norms society",
      "List three unwritten expectations at school and compare them with written rules.",
      "Is lining up without being asked an example of a norm or a physical object?", "A norm. It is a shared expectation about behaviour."),
    topic("Psychology research methods", "OpenStax", open+"psychology-2e/pages/2-2-approaches-to-research", "Lesson", "HSP psychology research observation survey sample",
      "Compare what you can learn from a survey with what you can observe directly.",
      "Why might surveying only your own friends give a biased picture of a whole school?", "Friends are a convenience sample. Shared interests can make other viewpoints less likely to appear."),
    primary,
  ],
  tech: [
    topic("Design & test a prototype", "TeachEngineering", "https://www.teachengineering.org/design/designprocess", "Lesson", "TDJ TIJ TAS engineering design prototype",
      "Choose a problem and write one measurable requirement before sketching a solution.",
      "How would you make “build a strong bridge” testable?", "Specify a span, load and time. For example, a paper model must span 20 cm and hold 100 g for ten seconds."),
    animation, circuits, logic,
  ],
  languages: [
    topic("Listening for detail", "ELLLO", "https://www.elllo.org/index-A2.htm", "Practice", "ESL ELD english listening comprehension",
      "Try an audio exercise without the transcript, then replay the part you missed.",
      "What should you listen for if someone is changing an appointment?", "Identify the original date and time, the new date and time, and any change of place."),
    listening,
    topic("Look up words in context", "Cambridge Dictionary", "https://dictionary.cambridge.org/dictionary/english/bank", "Tool", "spanish italian german portuguese dictionary vocabulary translation",
      "Compare example phrases for two meanings of the same word.",
      "Why could translating “bank” in isolation go wrong?", "It may refer to a financial institution or the land beside a river. The surrounding sentence identifies the meaning."),
  ],
  careers: [
    topic("Levels of government", "Government of Canada", "https://www.canada.ca/en/democratic-institutions/services/democracy-canada.html", "Lesson", "CHV2O civics citizenship municipal provincial federal elections",
      "Sort public services by level of government and explain one local example.",
      "Which level of government would usually handle a request for a new neighbourhood park in Markham?", "The municipal government. Local parks are typically a city responsibility."),
    topic("Write your first résumé", "Purdue OWL", owl+"job_search_writing/resumes_and_vitas/resume_workshop/", "Practice", "GLC2O careers resume jobs skills co-op",
      "Rewrite one club activity as an action, a task and a result. Use accurate details.",
      "What is a stronger way to describe “helped at a club”?", "For example, “Organized weekly rehearsal schedules for 12 members.” Use your own role and numbers."),
    topic("Plan course selections", "PETHS Guidance", peths+"guidance", "Tool", "GLC pathways graduation prerequisites careers",
      "Find the guidance contact for your question and list the courses you are considering.",
      "What should you check before choosing a Grade 12 course?", "Look up its prerequisites and whether it meets the requirements for the program you want. Confirm your plan with guidance."),
  ],
  other: [sources, writing, primary, graph],
};

export const CURRICULUM = "https://www.dcp.edu.gov.on.ca/en/curriculum";

const generic = new Set(["test", "unit", "quiz", "review", "assignment", "project"]);
const classWords = new Set(["grade", "academic", "applied", "period", "open", "college", "university", "workplace", "semester", "course", "class"]);
const shortTopics = new Set(["wwi", "ww1", "dna", "mla", "xor", "gis"]);
const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function filterResources(subject: Subject, course: string, upcoming: string, query: string, format: string) {
  const words = (text: string) => normalize(text).split(/[^\p{L}\d]+/u).filter(Boolean);
  const code = courseCode(course);
  // Use the grade as a fallback for class names without a course code.
  const grade = !code && /\bgrade\s*(9|10|11|12)\b/i.exec(course)?.[1];
  const hints = new Set(words(upcoming).filter(w => (w.length >= 4 || shortTopics.has(w)) && !generic.has(w)));
  // Words from the class name that say what it's about, not "grade", "period" or a teacher's name.
  const title = new Set(words(course).filter(w => w.length >= 4 && !classWords.has(w)));
  const search = words(query);
  return RESOURCES[subject].flatMap(r => {
    const text = normalize([r.name,r.provider,r.what,r.tags,r.question,r.format].join(" "));
    if ((format && format !== r.format) || !search.every(w => text.includes(w))) return [];
    const terms = new Set(words(r.name + " " + r.tags));
    const matched = [...hints].filter(w => terms.has(w));
    const codes = r.tags.split(" ").filter(t => /^[A-Z]{3}([1-4][A-Z0-9])?$/.test(t));
    const specificity = code && codes.includes(code) ? 6 : code && codes.includes(code.slice(0, 3)) ? 3 : 0;
    const gradeFit = grade && codes.some(c => Number(c[3]) + 8 === Number(grade)) ? 2 : 0;
    const score = matched.length * 10 + specificity + gradeFit + [...title].filter(w => terms.has(w)).length;
    return [{ resource: r, score, matched }];
  }).sort((a,b) => b.score - a.score);
}


/** Prioritize the next assignment. Rotate equally relevant prompts each day. */
export function warmupFor(subject: Subject, course: string, upcoming: string, day: string) {
  const ranked = filterResources(subject, course, upcoming, "", "");
  if (!ranked.length || (!ranked[0].score && subject === "other")) return;
  const best = ranked.filter(r => r.score === ranked[0].score);
  return best[Math.floor(Date.parse(day) / 86400000) % best.length].resource;
}
