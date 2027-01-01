/* =====================================================================
   FOLIO — Curated Starter Library (9 Books · 4 Authors · 2 Series · 9 Colors)
   Pairs with our bespoke painterly oil & SVG covers in assets/covers/
   ===================================================================== */

(function (global) {
  'use strict';

  function buildChapters(chapterDefs) {
    return chapterDefs.map((ch, idx) => {
      const plain = ch.paragraphs.join(' ');
      const wc = plain.split(/\s+/).filter(Boolean).length;
      const bodyHtml = ch.paragraphs.map((p, pIdx) => {
        if (p === '---') return '<hr />';
        if (p.startsWith('> ')) return `<blockquote>${p.slice(2)}</blockquote>`;
        const cls = pIdx === 0 ? ' class="lead-para"' : '';
        return `<p${cls}>${p}</p>`;
      }).join('\n');

      return {
        id: `ch-${idx}`,
        index: idx,
        title: ch.title,
        html: `
          <div class="chapter-opener">
            <div class="chapter-kicker">Chapter ${idx + 1}</div>
            <h2 style="font-size:2.05em;margin-top:0">${ch.title}</h2>
            <div class="chapter-ornament"></div>
          </div>
          ${bodyHtml}
        `,
        plainText: plain,
        wordCount: wc,
      };
    });
  }

  const RAW_SAMPLES = [
    {
      id: 'sample-glass-observatory',
      title: 'The Glass Observatory',
      author: 'Elena Vance',
      series: 'Meridian Chronicles',
      seriesIndex: 1,
      year: 2024,
      publisher: 'Northwind Press',
      coverUrl: 'assets/covers/glass-observatory.jpg',
      colorHex: '#254a84',
      colorRgb: '37, 74, 132',
      colorFamily: 'cobalt',
      colorHue: 217,
      isLightCover: false,
      progress: 0.36,
      lastChapter: 0,
      lastPageRatio: 0.55,
      lastReadAt: Date.now() - 1000 * 60 * 35,
      description: 'Atop the storm-scoured headland of Verra, an astronomer inherits a brass-ringed glass dome whose lenses map not the stars above, but the tides of forgotten hours.',
      chapters: [
        {
          title: 'The Headland of Brass & Glass',
          paragraphs: [
            'The path to the observatory climbed forty-two switchbacks of wet slate before the sea vanished beneath the fog. By dusk, Mara could no longer hear the gulls—only the rhythmic breathing of the surf far below and the faint metallic hum of the dome ribs contracting against the Atlantic chill.',
            'Her uncle had left three sentences in the envelope delivered to her flat in Edinburgh: Keep the north shutter oiled. Never calibrate the third lens after moonset. And trust the salt marks on the ledger before you trust the clocks.',
            'Inside, the gallery smelled of linseed oil, cedar dust, and cold rainwater. Moonlight spilled through two hundred curved panes of hand-blown glass, laying pale lattice shadows across the parquet floor. At the center rose the meridian telescope—not black iron as she had expected, but pale oxidized bronze inscribed with constellations that appeared in no Admiralty chart.',
            'She set her lantern on the oak desk. On the blotter lay an open logbook, its ink still sharp as fresh rain. The final entry bore a date seven winters ahead of the current calendar, written in her uncle’s slanted, unmistakable hand.',
            '---',
            '> “We assume light travels only to show us where a star once stood. In the glass dome, light also arrives as an echo from the rooms we have not yet entered.”',
            'Mara traced the brass vernier with her thumb. It turned without resistance, as smoothly as though someone had greased the worm gear only hours before. High above, a slender sliver of sky widened between the shutters, revealing a cobalt expanse dusted with razor-sharp stars.',
            'She lifted the brass eyepiece cap. The air in the room seemed to thicken and hush. Through the crystal triplet, the distant horizon did not dip into night—it bent upward like the rim of an enormous teacup, glowing softly with tiny amber lanterns along a coastline that did not exist on any modern map.',
            'For a long minute she did not breathe. Then a chime rang once from the stairwell clock—deep, bronze, and entirely out of step with the pocket watch resting in her coat.',
            'She turned back to the logbook and began to read from the first page, while outside the wind swept fresh mist over the cliffs and the great dome murmured softly in its iron track.',
          ],
        },
        {
          title: 'Lanterns on the False Horizon',
          paragraphs: [
            'By the third night, Mara had mapped eleven discrepancies between the harbor chart and the southern arc of the glass. Each mismatch pulsed faintly when the tide slackened, as though the ocean itself were holding its breath to let the lens focus.',
            'Down in the village, the baker spoke of her uncle with careful affection. “A quiet man,” he said, wrapping sourdough in brown paper. “Always bought lamp oil in odd numbers. Said a full shelf makes a keeper lazy.”',
            'When Mara climbed back up through the juniper scrub, the mist had parted entirely. Cobalt dusk settled over the cliff like dyed silk. She paused on the terrace steps and noticed footprints in the damp moss beside the basement cistern—narrow, heeled, moving steadily toward the cellar arch.',
            'Inside, the brass pendulum stood dead still. The ledger lay open to a blank sheet whose upper corner carried a tiny wax seal stamped with three concentric rings. A cold draft whispered across her ankles, bearing the faint brine scent of kelp beds and old harbor rope.',
            'She descended the spiral stair with the lantern held low. Beneath the observatory’s foundations lay a circular brick vault lined with glass jars of seawater, each labeled with a latitude and a year. The earliest tag read 1794; the latest had not yet dried.',
          ],
        },
        {
          title: 'The Third Meridian',
          paragraphs: [
            'There comes a moment in any long watch when fatigue sharpens into clarity. On the seventh evening of the new moon, Mara unlocked the mahogany case beneath the pier and withdrew the third lens—a disc of pale blue crown glass barely thicker than a sovereign.',
            'As she seated it into the collar, the iron struts along the ceiling sang a low, resonant chord. Every lantern inside the dome dimmed in unison, drawing the room into deep indigo twilight.',
            'Through the eyepiece, three coastlines overlapped like translucent vellum sheets: the jagged cliffs she knew, a broad walled harbor lit by tall braziers, and a quiet white lighthouse perched where only open ocean rolled today.',
            'She dipped her nib into iron-gall ink and opened a fresh page of the ledger. Whatever her uncle had been guarding, it was not a secret meant to be locked in the dark—it was a conversation kept open across the water, waiting patiently for the next keeper willing to look.',
          ],
        },
      ],
    },
    {
      id: 'sample-silent-astrolabe',
      title: 'The Silent Astrolabe',
      author: 'Elena Vance',
      series: 'Meridian Chronicles',
      seriesIndex: 2,
      year: 2025,
      publisher: 'Northwind Press',
      coverUrl: 'assets/covers/silent-astrolabe.jpg',
      colorHex: '#256c70',
      colorRgb: '37, 108, 112',
      colorFamily: 'teal',
      colorHue: 183,
      isLightCover: false,
      progress: 0.14,
      lastChapter: 0,
      lastPageRatio: 0.2,
      lastReadAt: Date.now() - 1000 * 60 * 60 * 24 * 2,
      description: 'Recovered from a flooded sea-cave off the northern shoals, an oxidized brass astrolabe hums whenever fog settles over the salt marshes—pointing inland instead of north.',
      chapters: [
        {
          title: 'Verdigris & Low Tide',
          paragraphs: [
            'At spring low tide the sea pulled back farther than anyone in the estuary remembered, uncovering sunken stone bollards draped in emerald ribbon-weed and the ribcage of a coastal brig no one could name.',
            'Mara waded ankle-deep into the glass-still lagoon, her sleeves rolled past her elbows. Beneath a sheen of pale verdigris silt, something curved caught the silver evening light. She knelt, ignoring the chill seeping through her trousers, and lifted a heavy brass wheel free of the sand.',
            'It was twice the size of a navigator’s astrolabe and twice as intricate. Delicate latticework arcs twisted inward like skeletal coral, engraved with unfamiliar tidal markers instead of degrees of altitude.',
            'When she shook the water clear, no droplet clung to the inner rete. The metal felt faintly warm against her palm—the gentle heat of a stone left out in late summer sun.',
            '---',
            '> “All brass remembers the hand that hammered it; a drowned instrument remembers the water too.”',
            'Back aboard the skiff, she set the wheel inside a wool-lined crate. Twice before they reached the jetty, the needle of her pocket compass swung smoothly away from magnetic north to rest dead-center toward the aft locker.',
          ],
        },
        {
          title: 'Charts Without Land',
          paragraphs: [
            'The harbor archive smelled of damp hemp and archival glue. Spread across two cedar trestles, the nineteenth-century soundings showed a narrow tidal channel that ended abruptly in a blank oval—left unshaded by the cartographer as if his hand had refused to enter.',
            'Mara laid the silent astrolabe directly on the parchment. Its outer pointer drifted a fraction of an inch toward the unmarked curve, clicking softly once against the brass stop.',
            'Outside, rain began to mist the leaded panes, turning the evening estuary into a sheet of hammered teal glass. She opened her sketchbook and began copying every glyph carved along the instrument’s rim.',
          ],
        },
        {
          title: 'The Salt Archive',
          paragraphs: [
            'Following the instrument meant leaving the coastal road before dawn, when reeds glittered gray with dew and herons lifted from the ditches without a sound. Three miles inland, where old salt-pans stepped down toward a forgotten dyke, the fog stopped abruptly like a curtain.',
            'Inside the stone sluice-house rested a low granite plinth carved with a circular recess the exact diameter of her brass wheel. When she lowered it into place, the surrounding marsh fell wonderfully, impossibly quiet.',
            'A faint line of pale light traced the hidden canal toward the east—reminding her that the Meridian was never a boundary on a globe, but a promise etched beneath the surface of the world.',
          ],
        },
      ],
    },
    {
      id: 'sample-embers-meridian',
      title: 'Embers of the Fifth Meridian',
      author: 'Elena Vance',
      series: 'Meridian Chronicles',
      seriesIndex: 3,
      year: 2026,
      publisher: 'Northwind Press',
      coverUrl: 'assets/covers/embers-meridian.svg',
      colorHex: '#a8282b',
      colorRgb: '168, 40, 43',
      colorFamily: 'crimson',
      colorHue: 358,
      isLightCover: false,
      progress: 0,
      lastChapter: 0,
      lastPageRatio: 0,
      lastReadAt: null,
      description: 'Under a crimson eclipse visible only from the basalt ridge, Mara confronts the final arc of her uncle’s ledger and learns the price of closing the circle.',
      chapters: [
        {
          title: 'Crimson Corona',
          paragraphs: [
            'The eclipse began ten minutes before sunset, draining the slate ridges of color until every boulder glowed like cooled iron beside a forge. High above the pass, the sun narrowed into a razor-thin ring of apricot fire framed by dark carmine cloud.',
            'Mara tightened the strap of her field case and paused beside the cairn where the three paths met. Ahead, the granite steps climbed cleanly into the scarlet dusk, swept bare of scree by centuries of dry wind.',
            'She had carried the glass lens from the cliff dome and the brass wheel from the lagoon across four hundred miles of cold hills. In the hush of totality, they began to answer one another with a barely audible shimmer of harmonics.',
            '---',
            '> “Every map has a seam where the cartographer must choose between faithfulness to what is and mercy for what remains.”',
            'When the first drift of orange embers lifted from the valley floor—not sparks from any fire, but tiny motes of sunlit dust caught in the thermal updraft—she knew the fifth meridian was finally open.',
          ],
        },
        {
          title: 'The Ridge at Totality',
          paragraphs: [
            'Inside the circular stone wall atop the peak stood no roof, only an iron gnomon angled toward the zenith and a narrow ring of dark marble inlaid with gold degrees. Mara knelt and dusted away the lichen with her glove.',
            'Below her, the entire coast stretched out in deep burgundy twilight, its bays shining faintly like beaten copper. For the first time she could see all three stations at once—the cliff dome, the salt marsh, and this high basalt crown—forming a quiet triangle across the darkening earth.',
          ],
        },
        {
          title: 'Afterglow',
          paragraphs: [
            'Totality lasted four minutes and eleven seconds. In that bright-rimmed dark, Mara chose neither to break the instruments nor to hide them again. Instead, she recorded the exact coordinates in plain script—leaving the door unlocked for the next curious traveler.',
            'When the white crescent of sun returned, the chill broke at once. Warmth flowed down the granite steps, turning crimson stone back to gray, and far to the west a single bell rang out over the harbor.',
          ],
        },
      ],
    },
    {
      id: 'sample-cedar-ink',
      title: 'Chronicles of Cedar & Ink',
      author: 'Marcus Thorne',
      series: '',
      seriesIndex: null,
      year: 2023,
      publisher: 'Alder & Oak',
      coverUrl: 'assets/covers/cedar-ink.jpg',
      colorHex: '#b36b28',
      colorRgb: '179, 107, 40',
      colorFamily: 'amber',
      colorHue: 29,
      isLightCover: false,
      progress: 0.68,
      lastChapter: 1,
      lastPageRatio: 0.4,
      lastReadAt: Date.now() - 1000 * 60 * 60 * 6,
      description: 'Twelve luminous seasonal essays written at an outdoor cedar table in the Cascade foothills—celebrating slow craft, fountain pens, morning fog, and quiet solitude.',
      chapters: [
        {
          title: 'October Light Through Cedar',
          paragraphs: [
            'Every autumn I drag the battered pine desk out from the porch roof to the flat clearing beneath the twin western red cedars. The wood has warped slightly over nine winters; the left drawer sticks whenever the barometer drops below thirty. I would not trade it for mahogany.',
            'At eight in the morning the sun slips through the high boughs in long diagonal shafts, illuminating drifting pine pollen and cooling steam from a stoneware mug. An inkwell sits at the upper right corner, catching amber reflections like a tiny square of stained glass.',
            'Writing outdoors alters the cadence of a sentence. Indoors, beneath flat ceiling glare, the mind grows impatient and brittle. Beneath swaying needles, a paragraph learns to breathe at the pace of wind crossing a mossy ridge.',
            '---',
            '> “Attention is the oldest form of hospitality. When you sit still long enough, the forest forgets you are a visitor.”',
            'Yesterday a Douglas squirrel paused on the near corner of the desk, inspected the brass nib, decided it was inedible, and vanished up forty feet of furrowed bark in three heartbeats. I dipped my pen and returned to the page.',
          ],
        },
        {
          title: 'Notes on Slow Paper',
          paragraphs: [
            'Thick cotton paper remembers pressure. Run your fingertips over the reverse side of a handwritten page and you can feel the faint relief of a hurried morning, the lighter stroke of a hesitant apology, the crisp underline of a truth discovered mid-sentence.',
            'We are told speed is a kindness—that anything made faster is automatically more generous. Yet the meals we recall years later simmered all afternoon, and the books that stay open beside our beds were composed one quiet hour at a time.',
            'Every October I bind my loose foolscap sheets between boards wrapped in burnt-sienna linen. They sit imperfectly on the shelf, edges feathered slightly from damp morning air, carrying the unmistakable aroma of rain and woodsmoke.',
          ],
        },
        {
          title: 'First Frost & Lanterns',
          paragraphs: [
            'By mid-November the ink thickens if I leave the glass bottle uncapped too long. Silver frost stitches along the undersides of fallen sword ferns, turning the forest floor into quiet lace until noon.',
            'One more morning at the clearing desk, then I will lift the pine drawers back onto the sheltered veranda until April. The cedar shadows lean longer each week, amber dimming gradually toward umber and warm charcoal.',
            'Good work asks only for a flat surface, steady light, and the willingness to begin again tomorrow.',
          ],
        },
      ],
    },
    {
      id: 'sample-botanica-nocturna',
      title: 'Botanica Nocturna',
      author: 'Claire Delacroix',
      series: '',
      seriesIndex: null,
      year: 2024,
      publisher: 'Verdant Folio',
      coverUrl: 'assets/covers/botanica-nocturna.jpg',
      colorHex: '#2f684c',
      colorRgb: '47, 104, 76',
      colorFamily: 'emerald',
      colorHue: 150,
      isLightCover: false,
      progress: 0,
      lastChapter: 0,
      lastPageRatio: 0,
      lastReadAt: null,
      description: 'An illustrated night-walk through Victorian glasshouses and wild conservatories, profiling night-blooming ferns, silver moths, and the architecture of quiet green light.',
      chapters: [
        {
          title: 'The Glasshouse After Rain',
          paragraphs: [
            'Most visitors see a conservatory at noon, when glass burns white and every frond shrinks into bright contrast. To know the true character of a glasshouse, you must step inside twenty minutes after dusk, when rain still beads along the wrought-iron mullions and the air smells sharply of wet slate and crushed eucalyptus.',
            'In that emerald half-light, ordinary maidenhair ferns appear luminous, as though storing the final reserves of afternoon sun inside their fine green lace. Droplets fall at unhurried intervals from high palm fronds, echoing faintly against the cast-iron floor grates.',
            'It is then the moths arrive—pale ivory apparitions drawn to the damp warmth inside the glass. They rest along the rusted rivets with folded wings like torn scraps of vellum, lifting briefly whenever the wind brushes the roof vents.',
            '---',
            '> “A conservatory is a truce between glass and wilderness, negotiated fresh every single evening.”',
            'Along the stone edging grows a colony of moss older than the panes above it. Brush a palm gently across the cushion and it holds the crisp chill of a woodland stream.',
          ],
        },
        {
          title: 'Architects of Shade',
          paragraphs: [
            'Victorian engineers understood humidity as a structural material. Every slender iron arch was sloped precisely so condensation slid gracefully down the ribs rather than splashing onto fragile orchids below.',
            'Between the stone benches, narrow pathways curved without ever turning sharply, encouraging visitors to slow their stride and look upward into the canopy of tree ferns and trailing ivy.',
          ],
        },
        {
          title: 'Night-Blooming Taxonomies',
          paragraphs: [
            'While daylight gardens clamor for notice in reds and golds, the nocturnal conservatory speaks in whispers: silver-backed leaves, alabaster petals, and crisp botanical fragrance engineered purely for dark air.',
            'By midnight the last city traffic dissolves into quiet hum. Inside the green cathedral, only the steady drip of dew marks the turning of the clock.',
          ],
        },
      ],
    },
    {
      id: 'sample-velvet-frequencies',
      title: 'Velvet Frequencies',
      author: 'Julian Sato',
      series: 'Nocturne Essays',
      seriesIndex: 1,
      year: 2024,
      publisher: 'Evening Press',
      coverUrl: 'assets/covers/velvet-frequencies.svg',
      colorHex: '#633d92',
      colorRgb: '99, 61, 146',
      colorFamily: 'violet',
      colorHue: 267,
      isLightCover: false,
      progress: 0.48,
      lastChapter: 0,
      lastPageRatio: 0.7,
      lastReadAt: Date.now() - 1000 * 60 * 60 * 14,
      description: 'Reflections on urban silence, late-night radio broadcasts, wet neon pavement, and the gentle architecture of listening in a crowded modern century.',
      chapters: [
        {
          title: 'Cities After One O’Clock',
          paragraphs: [
            'Between one and four in the morning, every metropolis softens into an entirely different instrument. The harsh brass of daytime sirens and delivery vans gives way to a deeper violet register: humming transformer boxes, distant commuter rail lines, and the soft hiss of tires over rain-slick avenues.',
            'Standing on a sixth-floor balcony, you begin to notice concentric pockets of quiet. A single lit window three blocks over turns into a beacon—proof that someone else is awake, brewing tea, finishing a painting, or reading the final thirty pages of a novel they refused to close.',
            'Acoustic space shapes emotional memory far more powerfully than architecture. Close your eyes and recall your childhood home: rarely do you remember the exact wallpaper first. You hear the creak of the third stair tread, the tick of a wall clock, the kettle sighing before it boiled.',
            '---',
            '> “Silence is never the absence of sound; it is the room spacious enough for small sounds to finally be heard.”',
            'When the violet haze hangs low over wet rooftops, even familiar streets feel newly translated—quieter, kinder, and faintly luminous.',
          ],
        },
        {
          title: 'Late-Night Transmissions',
          paragraphs: [
            'There is a singular intimacy to voices arriving over warm analog radio after midnight. With no crowd in the room and no bright screen demanding a click, language slows back down to human measure.',
            'The finest broadcasters never shout to compete with static. They speak as though sitting across a kitchen table while rain taps steadily against the dark windowpane.',
          ],
        },
        {
          title: 'Echoes in Glass',
          paragraphs: [
            'To listen well is an act of patience. You resist filling every pause with commentary, allowing the ring of a conversation to fade naturally before offering a reply.',
            'When dawn threads pale lavender along the eastern parapet, the city wakes once more—yet the quiet rhythm learned in the violet hours lingers quietly beneath the noise.',
          ],
        },
      ],
    },
    {
      id: 'sample-salt-house',
      title: 'Letters from the Salt House',
      author: 'Julian Sato',
      series: 'Nocturne Essays',
      seriesIndex: 2,
      year: 2025,
      publisher: 'Evening Press',
      coverUrl: 'assets/covers/salt-house.jpg',
      colorHex: '#dcd3c2',
      colorRgb: '220, 211, 194',
      colorFamily: 'ivory',
      colorHue: 39,
      isLightCover: true,
      progress: 1.0,
      lastChapter: 2,
      lastPageRatio: 1,
      lastReadAt: Date.now() - 1000 * 60 * 60 * 24 * 5,
      description: 'Postcards and luminous winter letters composed from a whitewashed coastal lighthouse cottage, meditating on minimalism, silver sea fog, and keeping only what endures.',
      chapters: [
        {
          title: 'Whitewash & Horizon',
          paragraphs: [
            'When the morning fog settles thickly enough, the boundary between sea and sky dissolves into one seamless expanse of warm alabaster. From the kitchen window it appears as though the cottage floats gently inside a porcelain bowl.',
            'I brought only two crates of books, a kettle, and six wool sweaters. Within three days I forgot the restlessness that had followed me up the coastal lane. Empty walls do not feel austere once sunlight begins sketching slow silver arcs across the plaster.',
            'Every afternoon at four I walk down the chalk track to collect driftwood smoothed pale by winter tides. The salt air leaves a delicate crystalline sheen on the window glass that catches the sunset in quiet pearl.',
            '---',
            '> “Clarity rarely arrives by adding another ornament. More often it begins the morning you set one unnecessary thing down.”',
          ],
        },
        {
          title: 'Notes on Sea Fog',
          paragraphs: [
            'Fog rearranges distance with gentle mercy. The headland across the cove disappears; a solitary fence post twenty paces away takes on the quiet authority of a monument.',
            'On such mornings, correspondence flows effortlessly. Without news feeds competing for breath, a single letter becomes a true visit across the miles.',
          ],
        },
        {
          title: 'Packing Light for Spring',
          paragraphs: [
            'When the ferry returns in April, the meadows above the cliff shine with pale thrift and yellow gorse. I swept the hearth clean, folded the linen curtains, and left a small jar of sea-glass on the windowsill for the next guest.',
            'Every home we love eventually teaches us the same lesson: carry fewer possessions, read deeper books, and leave the lamp warm beside the door.',
          ],
        },
      ],
    },
    {
      id: 'sample-iron-alabaster',
      title: 'Iron and Alabaster',
      author: 'Soraya Haddad',
      series: '',
      seriesIndex: null,
      year: 2025,
      publisher: 'Monolith Books',
      coverUrl: 'assets/covers/iron-alabaster.jpg',
      colorHex: '#232224',
      colorRgb: '68, 62, 52',
      colorFamily: 'obsidian',
      colorHue: 38,
      isLightCover: false,
      progress: 0.22,
      lastChapter: 0,
      lastPageRatio: 0.35,
      lastReadAt: Date.now() - 1000 * 60 * 60 * 24 * 3,
      description: 'A luminous architectural study of shadow, curved stone vaults, and the delicate razor-thin lines of natural sunlight that turn dark quiet halls into living galleries.',
      chapters: [
        {
          title: 'The Weight of Shadow',
          paragraphs: [
            'Modern buildings fear darkness. They flood every corridor with uniform white glare until stone looks like painted drywall and silence becomes impossible to locate. Yet the master builders of antiquity treated shadow as their finest pigment.',
            'Step beneath a dark carved basalt arch at noon. Where a single narrow fissure admits a blade of sunlit amber, the curve of the masonry springs suddenly to life—its subtle chisel marks, its ancient grain, its quiet poise emerging dramatically from obsidian stillness.',
            'We admire bright rooms for what they reveal, yet we remember dim halls for how they make us feel: grounded, unhurried, and keenly aware of our own breathing.',
            '---',
            '> “Light draws the outline of a room, but shadow supplies its depth and its memory.”',
          ],
        },
        {
          title: 'Arches Without Ornament',
          paragraphs: [
            'Strip away gilding and cornice molding and only proportion remains. A well-turned vault needs no fresco to command respect; its pure curve gathers tension cleanly from the keystone down into the dark plinth.',
            'Walk slowly through an arcade at dusk and watch the golden line migrate fraction by fraction across the stone—a silent sundial measured in hours rather than clicks.',
          ],
        },
        {
          title: 'Nocturnal Quietude',
          paragraphs: [
            'Darkness grants mercy to tired eyes. Whether inside a cool vaulted library or behind a well-crafted screen after midnight, muted charcoal surfaces let bright ideas shine without straining the mind.',
          ],
        },
      ],
    },
    {
      id: 'sample-saffron-cartographer',
      title: 'The Saffron Cartographer',
      author: 'Soraya Haddad',
      series: '',
      seriesIndex: null,
      year: 2026,
      publisher: 'Monolith Books',
      coverUrl: 'assets/covers/saffron-cartographer.svg',
      colorHex: '#cc9430',
      colorRgb: '204, 148, 48',
      colorFamily: 'gold',
      colorHue: 38,
      isLightCover: false,
      progress: 0,
      lastChapter: 0,
      lastPageRatio: 0,
      lastReadAt: null,
      description: 'Across shifting saffron dunes, a young mapmaker learns to chart trade winds, star azimuths, and wells that appear only when dawn strikes the sand ridges at a certain angle.',
      chapters: [
        {
          title: 'Ink of Ochre & Saffron',
          paragraphs: [
            'In the southern oasis no cartographer trusts ink mixed solely from soot. Black fades to pale dust under noon glare; instead, masters steep crushed saffron threads with acacia gum until the mixture glows like liquid honey on sheepskin vellum.',
            'Nadia spread her linen compass roll across the cool saddle blanket before sunrise. The dunes stretched east like sleeping bronze waves, each windward slope burning pale ochre while its leeward shadow pooled deep espresso brown.',
            'How do you map a landscape that redraws itself every time a gale sweeps off the plateau? Her teacher had laughed when she asked the same question five years ago. “You do not map the sand,” he answered. “You map the stars, the wells, and the angle of the afternoon shadow.”',
            '---',
            '> “A true compass never promises the shortest road—only the honest direction home.”',
          ],
        },
        {
          title: 'The Shifting Ridge',
          paragraphs: [
            'By late afternoon the wind dropped altogether. Nadia knelt beside the crest and traced an eight-point compass rose directly into the firm golden crust, checking its axis against the lengthening shadow of her brass sighting rod.',
            'At golden hour even the simplest footprint looks sculpted by a master goldsmith—sharp crest lit warm cream, hollow filled with rich velvet umber.',
          ],
        },
        {
          title: 'Wells Beneath the Stars',
          paragraphs: [
            'Night arrived cleanly without haze. One by one the desert stars locked into position overhead, matching the faint golden ink lines preserved inside her rolled folio.',
            'Tomorrow she would ride north toward the stone passes—carrying one new well marked faithfully in warm saffron gold for the caravans still to come.',
          ],
        },
      ],
    },
  ];

  function createStarterDataset() {
    const books = [];
    const chaptersByBook = {};
    const now = Date.now();

    RAW_SAMPLES.forEach((raw, idx) => {
      const chapters = buildChapters(raw.chapters);
      const wordCount = chapters.reduce((acc, c) => acc + c.wordCount, 0);
      books.push({
        id: raw.id,
        title: raw.title,
        author: raw.author,
        series: raw.series,
        seriesIndex: raw.seriesIndex,
        description: raw.description,
        publisher: raw.publisher,
        year: raw.year,
        language: 'en',
        coverUrl: raw.coverUrl,
        colorHex: raw.colorHex,
        colorRgb: raw.colorRgb,
        colorFamily: raw.colorFamily,
        colorHue: raw.colorHue,
        isLightCover: Boolean(raw.isLightCover),
        wordCount,
        chapterCount: chapters.length,
        progress: raw.progress,
        lastChapter: raw.lastChapter,
        lastPageRatio: raw.lastPageRatio,
        addedAt: now - (RAW_SAMPLES.length - idx) * 86400000,
        lastReadAt: raw.lastReadAt,
        folderIds: raw.id === 'sample-glass-observatory' || raw.id === 'sample-cedar-ink' || raw.id === 'sample-velvet-frequencies'
          ? ['folder-late-night']
          : (raw.id === 'sample-salt-house' || raw.id === 'sample-botanica-nocturna' ? ['folder-weekend'] : []),
        isSample: true,
        needsColorScan: !raw.coverUrl.endsWith('.svg'),
      });
      chaptersByBook[raw.id] = chapters;
    });

    const folders = [
      {
        id: 'folder-late-night',
        name: 'Late Night Reads',
        description: 'Atmospheric fiction & essays best read with dark mode and rain.',
        color: '#d4a564',
        createdAt: now - 86400000 * 6,
      },
      {
        id: 'folder-weekend',
        name: 'Weekend Calm',
        description: 'Slow, restorative books for quiet mornings.',
        color: '#5fa382',
        createdAt: now - 86400000 * 4,
      },
    ];

    const annotationsByBook = {
      'sample-glass-observatory': {
        bookmarks: [
          {
            id: 'bm-seed-1',
            chapterIndex: 0,
            pageRatio: 0.45,
            chapterTitle: 'The Headland of Brass & Glass',
            excerpt: 'Moonlight spilled through two hundred curved panes of hand-blown glass…',
            createdAt: now - 3600000 * 5,
          },
        ],
        highlights: [
          {
            id: 'hl-seed-1',
            chapterIndex: 0,
            text: 'We assume light travels only to show us where a star once stood. In the glass dome, light also arrives as an echo from the rooms we have not yet entered.',
            color: 'amber',
            note: 'Favorite opening epigraph in the trilogy.',
            createdAt: now - 3600000 * 4,
          },
        ],
      },
    };

    return { books, chaptersByBook, folders, annotationsByBook };
  }

  global.FolioSamples = {
    createStarterDataset,
  };
})(window);
