// Edit your event here, then refresh the page. Everything below is made-up sample data.
const SECONDS_PER_SLIDE = 9;

// Times use the clock and time zone of the device showing the page.
// Leave EVENT_DATE empty to repeat the schedule every day, or set one day, like "2030-06-15".
const EVENT_DATE = "";

const TITLE = "Maple Street Fair";

// Keep events in time order. After midnight, just carry on with "12:30am".
// Each event runs until the next one starts. The last one runs until LAST_EVENT_ENDS.
// sky: background color. Add dark: true when the background is light enough to need dark text.
const EVENTS = [
  { time: "9:00am", name: "Gates Open", sky: "#a9d3e8", dark: true },
  { time: "9:30am", name: "Pancake Breakfast", sky: "#ffd98a", dark: true },
  { time: "11:00am", name: "Pottery Demo", sky: "#ffc15e", dark: true },
  { time: "12:30pm", name: "Food Trucks & Lunch", sky: "#ff8a5b", dark: true },
  { time: "2:00pm", name: "Juggling Workshop", sky: "#a83a5b" },
  { time: "3:30pm", name: "Pie-Eating Contest", sky: "#8a2f5e" },
  { time: "3:30pm", name: "Face Painting", sky: "#68295f" },
  { time: "5:00pm", name: "Live Music on the Lawn", sky: "#3d2a66" },
  { time: "7:00pm", name: "Trivia Night", sky: "#25306b" },
  { time: "8:30pm", name: "Outdoor Movie", sky: "#162250" },
];
const LAST_EVENT_ENDS = "10:30pm";

// A one-minute countdown on New Year's Eve, whatever the schedule says. Set to false to turn it off.
const NEW_YEAR_COUNTDOWN = true;
