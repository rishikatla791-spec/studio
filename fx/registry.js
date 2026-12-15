/* fx/registry.js: the 30 effects in the motion library, in the order the page shows them.
 * src: where the idea came from. 'reel1' is "20 Motion Design Effects You Should Know", 'reel2' is
 * "10 breathtaking sites that don't feel like AI slop" (milleemd), both shared by Rishi on 9 December 2026.
 * tech: what the effect runs on, shown on its card. try: one line telling people how to play with it. */

export const GROUPS = ['Transitions', 'Text', 'Small moments', 'Scroll', 'Cursor', '3D', 'Backgrounds'];

export const EFFECTS = [
  /* ---------------------------------------------------------------- transitions */
  { id: 'zoom-through', title: 'Zoom through', group: 'Transitions', use: 'For intros', src: 'reel1 #1', tech: 'GSAP', try: 'Plays on open. Press Replay to fly through again.' },
  { id: 'liquid-transition', title: 'Liquid transition', group: 'Transitions', use: 'For switching products', src: 'reel1 #3', tech: 'SVG + GSAP', try: 'Use the arrows to switch products.' },
  { id: 'mask-transition', title: 'Mask transition', group: 'Transitions', use: 'For opening a project', src: 'reel1 #6', tech: 'clip-path + GSAP', try: 'Click a project to open it.' },
  { id: 'shape-transition', title: 'Shape transition', group: 'Transitions', use: 'Hides the page load', src: 'reel1 #12', tech: 'GSAP', try: 'Press Replay to load the page again.' },
  { id: 'motion-trail', title: 'Motion trail', group: 'Transitions', use: 'Makes it feel fast', src: 'reel1 #14', tech: 'GSAP Flip', try: 'Click the record to send it to the player.' },

  /* ---------------------------------------------------------------- text */
  { id: 'kinetic-typography', title: 'Kinetic typography', group: 'Text', use: 'For big headlines', src: 'reel1 #7', tech: 'GSAP SplitText', try: 'Hover or tap the headline.' },
  { id: 'typewriter', title: 'Typewriter', group: 'Text', use: 'For AI chat replies', src: 'reel1 #13', tech: 'JS', try: 'Pick a prompt to see the reply type out.' },
  { id: 'glitch', title: 'Glitch', group: 'Text', use: 'For edgy brands', src: 'reel1 #10', tech: 'CSS', try: 'Hover or tap the word.' },

  /* ---------------------------------------------------------------- small moments */
  { id: 'pop-in', title: 'Pop-in', group: 'Small moments', use: 'For new messages', src: 'reel1 #2', tech: 'CSS spring', try: 'Press Replay, or send a new message.' },
  { id: 'count-up', title: 'Count-up', group: 'Small moments', use: 'For stats', src: 'reel1 #4', tech: 'JS', try: 'Press Replay to count again.' },
  { id: 'burst', title: 'Burst', group: 'Small moments', use: 'Rewards a tap', src: 'reel1 #11', tech: 'GSAP', try: 'Tap the heart.' },
  { id: 'shape-morph', title: 'Shape morph', group: 'Small moments', use: 'For icon swaps', src: 'reel1 #8', tech: 'GSAP MorphSVG', try: 'Tap the icon to swap it.' },
  { id: 'flip', title: 'Flip', group: 'Small moments', use: 'Saves space', src: 'reel1 #15', tech: 'CSS 3D', try: 'Hover or tap the card.' },
  { id: 'overshoot', title: 'Overshoot', group: 'Small moments', use: 'Feels less robotic', src: 'reel1 #18', tech: 'Spring', try: 'Switch between the tabs.' },
  { id: 'light-sweep', title: 'Light sweep', group: 'Small moments', use: 'Feels premium', src: 'reel1 #19', tech: 'CSS', try: 'Press Replay to send the light across again.' },
  { id: 'impact-shake', title: 'Impact shake', group: 'Small moments', use: 'Gives it weight', src: 'reel1 #20', tech: 'GSAP', try: 'Press Pay to stamp the invoice.' },

  /* ---------------------------------------------------------------- scroll */
  { id: 'parallax', title: 'Parallax', group: 'Scroll', use: 'Fakes 3D depth', src: 'reel1 #9', tech: 'GSAP', try: 'Scroll inside the frame, or move the pointer.' },
  { id: 'line-draw', title: 'Line draw', group: 'Scroll', use: 'Great for charts and maps', src: 'reel1 #17', tech: 'SVG', try: 'Press Replay to draw the route again.' },
  { id: 'scroll-comic', title: 'Scroll-driven comic', group: 'Scroll', use: 'Tells a story', src: 'reel2 #1 · nocturno', tech: 'GSAP ScrollTrigger', try: 'Scroll inside the frame. Every scroll draws the next panel.' },
  { id: 'paper-cutout', title: 'Paper cutout collage', group: 'Scroll', use: 'Feels handmade', src: 'reel2 #6 · trevornoah.com', tech: 'GSAP ScrollTrigger', try: 'Scroll inside the frame.' },
  { id: 'pull-back-reveal', title: 'Pull-back reveal', group: 'Scroll', use: 'Opens a big reveal', src: 'reel2 #10 · casadisolare.com', tech: 'GSAP ScrollTrigger', try: 'Scroll inside the frame to pull the camera back.' },

  /* ---------------------------------------------------------------- cursor */
  { id: 'point-cloud', title: 'Point cloud', group: 'Cursor', use: 'For heroes and intros', src: 'reel2 #8 · mkebsi.com', tech: 'Canvas', try: 'Move through the dots, or tap. Press Replay for the next shape.' },
  { id: 'particles', title: 'Particles', group: 'Cursor', use: 'For backgrounds', src: 'reel1 #5', tech: 'Canvas', try: 'Move the pointer through the word.' },
  { id: 'xray-cursor', title: 'X-ray cursor', group: 'Cursor', use: 'Reveals a hidden layer', src: 'reel2 #2 · landonorris.com', tech: 'clip-path', try: 'Move the pointer over the picture. On touch, drag.' },
  { id: 'liquid-motion', title: 'Liquid motion', group: 'Cursor', use: 'For hover effects', src: 'reel1 #16', tech: 'SVG filter', try: 'Hover or drag over the picture.' },

  /* ---------------------------------------------------------------- 3D */
  { id: 'draggable-3d-gallery', title: 'Draggable 3D gallery', group: '3D', use: 'Makes browsing play', src: 'reel2 #7 · unseen.co', tech: 'three.js', try: 'Drag the wall and throw it.' },
  { id: 'isometric-flyover', title: 'Isometric flyover', group: '3D', use: 'Explains a product', src: 'reel2 #5 · crosswire', tech: 'three.js', try: 'Scroll inside the frame to fly over the blocks.' },
  { id: 'walk-in-showroom', title: 'Walk-in showroom', group: '3D', use: 'Walks you into the work', src: 'reel2 #4 · truestaging', tech: 'three.js', try: 'Scroll inside the frame to walk in.' },
  { id: 'drivable-world', title: 'Drivable world', group: '3D', use: 'Makes the site a place', src: 'reel2 #3 · bruno-simon.com', tech: 'three.js', try: 'Drive with the arrow keys or WASD. On touch, hold the pad.' },

  /* ---------------------------------------------------------------- backgrounds */
  { id: 'liquid-gradient', title: 'Liquid gradient', group: 'Backgrounds', use: 'Colour that follows you', src: 'reel2 #9', tech: 'WebGL', try: 'Move the pointer across the frame.' },
];
