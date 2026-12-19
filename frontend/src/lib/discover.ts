import type { IconName } from "../components/Icon";

export const categories = {
  Volunteering: "heart", "Co-op": "briefcase", Scholarships: "award",
  Programs: "compass", Jobs: "building", Competitions: "trophy",
} satisfies Record<string, IconName>;

export type Category = keyof typeof categories;
export const areas = ["York Region", "Markham", "Richmond Hill", "Brampton", "Toronto", "Ontario", "Canada"] as const;
type Area = typeof areas[number];
export interface Listing {
  id: string;
  name: string;
  category: Category;
  area: Area;
  provider: string;
  eligibility: string;
  description: string;
  link: string;
  deadline?: { date: string; label: string };
}

// Official entry points checked Dec 18, 2026. A program page is not evidence
// that applications are currently open. Only date a specific published cycle.
export const directory: Listing[] = [
  {
    id: "markham", name: "Volunteer with the city", category: "Volunteering", area: "Markham",
    provider: "City of Markham", eligibility: "Ages 14+",
    description: "Help at the museum, art gallery, library or a city event. Start with volunteer registration and training.",
    link: "https://www.markham.ca/about-city-markham/volunteering",
  },
  {
    id: "placements", name: "Hospital, trades & hotel placements", category: "Co-op", area: "York Region",
    provider: "YRDSB", eligibility: "Co-op students",
    description: "Ask your co-op teacher about competitive placements at Markham Stouffville Hospital, hotels and construction firms the semester before co-op.",
    link: "https://markville-ss.yrdsb.ca/cooperative-education/Placement-Opportunities",
  },
  {
    id: "schulich", name: "Schulich Leader Scholarships", category: "Scholarships", area: "Canada",
    provider: "Schulich Leaders", eligibility: "Graduating students",
    description: "Planning a STEM degree? Ask guidance how to be your school's nominee. Your school's own deadline may be earlier.",
    link: "https://schulichleaders.com/high-school-nomination-process/",
    deadline: { date: "2027-01-27", label: "School nomination" },
  },
  {
    id: "richmondhill", name: "Observatory, camps & community events", category: "Volunteering", area: "Richmond Hill",
    provider: "City of Richmond Hill", eligibility: "Varies by role",
    description: "Browse youth roles in astronomy outreach, arts, aquatics and environmental stewardship through the city's volunteer portal.",
    link: "https://www.richmondhill.ca/parks-recreation-culture/volunteering/",
  },
  {
    id: "shad", name: "Shad summer program", category: "Programs", area: "Canada",
    provider: "Shad Canada", eligibility: "Grades 10–11",
    description: "Work on a team design challenge and explore science, business and technology on campus or online.",
    link: "https://www.shad.ca/apply/",
    deadline: { date: "2027-01-06", label: "Application" },
  },
  {
    id: "brampton", name: "Recreation volunteers", category: "Volunteering", area: "Brampton",
    provider: "City of Brampton", eligibility: "Ages 14+",
    description: "Support children's activities and recreation programs. Check the next seasonal intake and screening requirements.",
    link: "https://www.brampton.ca/EN/City-Hall/Employment/Seasonal/Pages/VolunteerOpportunities.aspx",
  },
  {
    id: "pcf", name: "Pascal, Cayley & Fermat math contests", category: "Competitions", area: "Canada",
    provider: "University of Waterloo", eligibility: "Grades 9–11",
    description: "Try a past math contest, then ask your math teacher to enter you through your school.",
    link: "https://cemc.uwaterloo.ca/contests/pcf",
    deadline: { date: "2027-02-09", label: "School order" },
  },
  {
    id: "markham-pool", name: "Pool & swim instructor jobs", category: "Jobs", area: "Markham",
    provider: "City of Markham", eligibility: "Role-specific training",
    description: "Compare aquatic assistant, lifeguard and swim instructor qualifications and find the city's recruitment links.",
    link: "https://www.markham.ca/sports-recreation-fitness/sports-recreation-programs/recreation-jobs",
  },
  {
    id: "rhpl", name: "Teen library volunteers", category: "Volunteering", area: "Richmond Hill",
    provider: "Richmond Hill Public Library", eligibility: "Grades 9–12",
    description: "Build technology and communication skills while helping at the library. You must live or attend high school in Richmond Hill.",
    link: "https://www.rhpl.ca/working-with-the-library/volunteer-opportunities",
  },
  {
    id: "yr-awards", name: "Graduation awards & scholarships", category: "Scholarships", area: "York Region",
    provider: "YRDSB", eligibility: "School selection",
    description: "Review board awards for achievement, mathematics and character. Ask guidance about school nominations and selection criteria.",
    link: "https://www2.yrdsb.ca/pol-103-awards",
  },
  {
    id: "brampton-library", name: "Youth program assistants", category: "Volunteering", area: "Brampton",
    provider: "Brampton Library", eligibility: "Youth volunteers",
    description: "Help run library activities for families, kids and teens. Check the program assistant form for the next recruitment period.",
    link: "https://www.bramptonlibrary.ca/your-library/your-support/volunteer",
  },
  {
    id: "yrcoop", name: "Earn credits at a workplace", category: "Co-op", area: "York Region",
    provider: "YRDSB", eligibility: "Secondary students",
    description: "Explore school-year and summer co-op. Talk to your guidance counsellor about courses that connect to your career interests.",
    link: "https://www2.yrdsb.ca/schools-programs/school-programs-nav/school-programs/cooperative-education",
  },
  {
    id: "spark", name: "Spark Lab summer program", category: "Programs", area: "Toronto",
    provider: "York University", eligibility: "Grades 9–12",
    description: "Spend a week doing hands-on science experiments in university labs. Review topics, session dates and fees.",
    link: "https://www.yorku.ca/science/youth-programs/summer/spark-lab-summer-program/",
  },
  {
    id: "recreation", name: "Recreation & aquatics jobs", category: "Jobs", area: "Toronto",
    provider: "City of Toronto", eligibility: "Some roles from 14",
    description: "Look for paid roles at pools, camps and community centres. Check the age and training required for each job.",
    link: "https://www.toronto.ca/home/jobs/information-for-applicants/recruitment-initiatives/recreation-jobs/important-information/",
  },
  {
    id: "oyap", name: "Youth apprenticeship", category: "Co-op", area: "Ontario",
    provider: "Ontario Youth Apprenticeship Program", eligibility: "Grades 11–12 · 15+",
    description: "Try trades such as carpentry or automotive repair for co-op credit. Ask guidance about the 14-credit requirement.",
    link: "https://www.ontario.ca/page/ontario-youth-apprenticeship-program",
  },
  {
    id: "loran", name: "Loran Award", category: "Scholarships", area: "Canada",
    provider: "Loran Scholars Foundation", eligibility: "Graduating students",
    description: "Explore an award for students who serve their community and demonstrate leadership. Review the next cycle's reference and transcript requirements.",
    link: "https://loranscholar.ca/the-program/how-to-apply/",
  },
  {
    id: "summer-institute", name: "Summer Institute volunteers", category: "Volunteering", area: "York Region",
    provider: "YRDSB", eligibility: "High school students",
    description: "Help younger students during summer activities. Check for the next year's application and time commitment.",
    link: "https://www2.yrdsb.ca/schools-programs/elementary-school/summer-programs/summer-institute/volunteer-experience-program",
  },
  {
    id: "poetry", name: "National recitation contests", category: "Competitions", area: "Canada",
    provider: "Poetry In Voice", eligibility: "Grades 7–12",
    description: "Perform poetry in English or French. Ask a teacher about representing your school in the junior or senior division.",
    link: "https://poetryinvoice.ca/recite/national-contests",
  },
  {
    id: "heritage", name: "Young Canada Works", category: "Jobs", area: "Canada",
    provider: "Canadian Heritage", eligibility: "Students aged 16–30",
    description: "Find student jobs in museums, archives and other heritage organizations. Check the employer's requirements before applying.",
    link: "https://www.canada.ca/en/canadian-heritage/services/funding/young-canada-works/students-graduates/heritage-organizations-students.html",
  },
  {
    id: "csc", name: "Canada Service Corps", category: "Volunteering", area: "Canada",
    provider: "Government of Canada", eligibility: "Ages 12–30",
    description: "Find a community service placement or explore a micro-grant for a project you lead. Check eligibility with the provider.",
    link: "https://www.canada.ca/en/services/youth/canada-service-corps/youth-volunteer.html",
  },
  {
    id: "shsm", name: "Specialist High Skills Major", category: "Programs", area: "Ontario",
    provider: "Ontario Ministry of Education", eligibility: "Grades 11–12",
    description: "Build a course plan around an industry you like and earn certifications. Ask which sectors your school offers.",
    link: "https://www.ontario.ca/page/specialist-high-skills-major",
  },
  {
    id: "trustee", name: "Student trustee elections", category: "Programs", area: "York Region",
    provider: "YRDSB", eligibility: "Student leadership",
    description: "Learn how student trustees represent your school, see voting dates and check the requirements to run in the next election.",
    link: "https://www2.yrdsb.ca/about-us/board-trustees/student-trustees/student-trustee-elections",
  },
  // From TSAC's Externals page (tsac.ca/externals), links checked Dec 19, 2026.
  {
    id: "volunteer-toronto", name: "Find a volunteer role", category: "Volunteering", area: "Toronto",
    provider: "Volunteer Toronto", eligibility: "Recommended by TSAC",
    description: "Search hundreds of roles with flexible hours, including virtual ones you can do from home.",
    link: "https://www.volunteertoronto.ca/",
  },
  {
    id: "yrfn", name: "Community gardens & food security", category: "Volunteering", area: "York Region",
    provider: "York Region Food Network", eligibility: "Recommended by TSAC",
    description: "Help in community gardens and food programs while learning about food insecurity in York Region.",
    link: "https://yrfn.ca/volunteer/",
  },
  {
    id: "girls-inc", name: "Mentor in after-school programs", category: "Volunteering", area: "York Region",
    provider: "Girls Inc. of York Region", eligibility: "Recommended by TSAC",
    description: "Mentor girls from vulnerable communities in after-school programs.",
    link: "https://www.girlsincyork.org/",
  },
  {
    id: "kortright", name: "Nature & energy centre volunteers", category: "Volunteering", area: "York Region",
    provider: "Kortright Centre", eligibility: "Recommended by TSAC",
    description: "Help visitors explore nature trails and renewable energy exhibits at the conservation centre in Vaughan.",
    link: "https://kortright.org/about-us/volunteer/",
  },
  {
    id: "yrpc", name: "York Region Presidents' Council", category: "Programs", area: "York Region",
    provider: "YRDSB", eligibility: "Student council members",
    description: "Student council members and student trustees from across the board raise student concerns with YRDSB.",
    link: "https://www2.yrdsb.ca/about-us/board-trustees/student-trustees/york-region-presidents-council-yrpc",
  },
  {
    id: "mmyc", name: "Mayor's Youth Council & youth events", category: "Programs", area: "Markham",
    provider: "City of Markham", eligibility: "Grades 8–12",
    description: "Teens who plan events and speak for Markham youth. Check the page for the next intake.",
    link: "https://www.markham.ca/sports-recreation-fitness/sports-recreation-programs/youth-councils-events",
  },
  {
    id: "youth-of-canada", name: "Youth of Canada contests", category: "Competitions", area: "Canada",
    provider: "Youth of Canada", eligibility: "Recommended by TSAC",
    description: "Student contests in photography, math, business, computing, visual arts, creative writing and more.",
    link: "https://www.youthofcanada.ca/",
  },
];

export function matchesListing(item: Listing, area: string, category: string, query: string) {
  const nearby = ["York Region", "Markham", "Richmond Hill", "Brampton", "Toronto"];
  if (area === "GTA" ? !nearby.includes(item.area)
    : area === "York Region" ? !nearby.slice(0,3).includes(item.area)
    : area && item.area !== area) return false;
  if (category && category !== item.category) return false;
  const text = [item.name, item.provider, item.description, item.category, item.eligibility, item.area].join(" ").toLowerCase();
  return query.toLowerCase().trim().split(/\s+/).every(word => text.includes(word));
}

// Only the student's explicit bookmarks affect the order. Keep unmatched
// listings accessible and leave the source order intact for ties.
export function similarToSaved(list: Listing[], ids: string[]) {
  const saved = directory.filter(entry => ids.includes(entry.id));
  function score(entry: Listing) {
    if (ids.includes(entry.id)) return -1;
    return saved.reduce((sum, other) => sum + (other.category === entry.category ? 2 : 0)
      + (other.area === entry.area ? 1 : 0), 0);
  }
  return [...list].sort((a,b) => score(b) - score(a));
}
