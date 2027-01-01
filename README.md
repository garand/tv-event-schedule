# TV Event Schedule

![The TV view rolling through the events, with live countdowns and what is on now in the corner](demo.gif)

A looping event schedule for a TV. It shows what's on now and what's coming up, with live countdowns, using the device's own clock. Plain HTML, CSS and JavaScript: nothing to install or build, and it works offline.

The schedule included here is made up. Replace it with your own.

## Use it

1. Edit `schedule.js`: the title, events, times and colors.
2. Open `index.html` in a browser on the computer connected to the TV.
3. Press `f` (or double-click) for full screen.

Left and right arrows move through the events. Space pauses and resumes.

To put it online, upload the folder to any static host.

By default the schedule repeats every day. Set `EVENT_DATE` in `schedule.js` to show it for one day only.

## On a phone

The same page shows the full schedule as a plain list, with past events dimmed and the current one highlighted.

## New Year's Eve countdown

At 11:59pm on December 31, the TV switches to a one-minute countdown in lit glass numbers (`midnight.js`), then returns to the schedule two minutes after midnight. Phones don't show it. Set `NEW_YEAR_COUNTDOWN` to `false` to turn it off.

To see it at any time, add `#rehearse=75` to the address for the schedule and then the whole countdown, or `#rehearse` for just the last 20 seconds.

The countdown looks best with graphics (hardware) acceleration turned on in the browser.
