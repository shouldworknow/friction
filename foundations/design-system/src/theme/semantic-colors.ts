import { defineSemanticTokens } from "@pandacss/dev";

// Values roles share because they mean the same, so they change together.
const shared = {
  // Red, for an error and for what can't be undone.
  redText: { value: { base: "{colors.red.light.11}", _dark: "{colors.red.dark.11}" } },
  redEdge: { value: { base: "{colors.red.light.9}", _dark: "{colors.red.dark.9}" } },
  // Mulberry's edge, for Friction's own: its primary action and its voice.
  mulberryEdge: { value: { base: "{colors.mulberry.light.9}", _dark: "{colors.mulberry.dark.9}" } },
  // Slate, quiet and low in chroma, for what leads somewhere or has focus.
  slateText: { value: { base: "{colors.slate.light.11}", _dark: "{colors.slate.dark.11}" } },
};

/**
 * Semantic color roles, each with a value for the light and dark themes.
 * Components and features use these, never the primitive scales. Keys become
 * tokens such as `colors.text.muted`.
 */
export const semanticColors = defineSemanticTokens.colors({
  surface: {
    page: {
      description: "The page behind everything else.",
      value: { base: "{colors.white}", _dark: "{colors.gray.dark.2}" },
    },
    panel: {
      description: "A panel on the page, set apart by its border rather than its fill.",
      value: { base: "{colors.white}", _dark: "{colors.gray.dark.2}" },
    },
    sunken: {
      description:
        "Content set into its surroundings, such as a record or the track of segmented tabs.",
      value: { base: "{colors.gray.light.2}", _dark: "{colors.gray.dark.1}" },
    },
    raised: {
      description:
        "A popover or dialog above the page. Lighter in dark, where shadows barely show.",
      value: { base: "{colors.white}", _dark: "{colors.gray.dark.4}" },
    },
    selected: {
      description:
        "The item a person has selected or is on, such as a row or the current page. A step past hover.",
      value: { base: "{colors.gray.light.5}", _dark: "{colors.gray.dark.6}" },
    },
    hover: {
      description:
        "A control under the pointer: a wash of the text color, so it shows on any surface, raised ones included.",
      value: {
        base: "color-mix(in srgb, {colors.gray.light.12} 6%, transparent)",
        _dark: "color-mix(in srgb, {colors.gray.dark.12} 6%, transparent)",
      },
    },
    loading: {
      description: "Where content is still on its way, such as a loading row's bars.",
      value: { base: "{colors.gray.light.3}", _dark: "{colors.gray.dark.4}" },
    },
    button: {
      description:
        "A button raised off what it sits on. In dark, a step past the raised fill, so it stays raised in a dialog.",
      value: { base: "{colors.white}", _dark: "{colors.gray.dark.5}" },
    },
    buttonHover: {
      description: "A raised button under the pointer.",
      value: { base: "{colors.gray.light.3}", _dark: "{colors.gray.dark.6}" },
    },
  },
  border: {
    default: {
      description: "The edge of a panel, and dividers within it.",
      value: { base: "{colors.gray.light.6}", _dark: "{colors.gray.dark.6}" },
    },
    quiet: {
      description: "Sets parts of a page apart without dividing it, such as the shell's header.",
      // About two thirds of the way from the page to a panel's edge, in each theme.
      value: { base: "{colors.gray.light.4}", _dark: "{colors.gray.dark.4}" },
    },
    button: {
      description:
        "The quiet edge of a raised button, which its label identifies. Clearer in dark, where its shadow barely shows.",
      value: { base: "{colors.gray.light.6}", _dark: "{colors.gray.dark.7}" },
    },
    strong: {
      description: "What needs more weight than an edge, such as a scrollbar's thumb.",
      value: { base: "{colors.gray.light.7}", _dark: "{colors.gray.dark.7}" },
    },
    control: {
      description:
        "The edge that shows where to type or choose, such as a field's or checkbox's, and a hovered citation's. 3:1 on every surface.",
      value: { base: "{colors.gray.light.9}", _dark: "{colors.gray.dark.9}" },
    },
    hover: {
      description: "The edge of a field, checkbox or radio button under the pointer.",
      value: { base: "{colors.gray.light.11}", _dark: "{colors.gray.dark.11}" },
    },
    selected: {
      description: "Marks the current item among others, such as the selected tab's underline.",
      value: { base: "{colors.gray.light.12}", _dark: "{colors.gray.dark.12}" },
    },
  },
  text: {
    default: {
      description: "Body text and headings.",
      value: { base: "{colors.gray.light.12}", _dark: "{colors.gray.dark.12}" },
    },
    muted: {
      description: "Supporting text, labels and metadata.",
      value: { base: "{colors.gray.light.11}", _dark: "{colors.gray.dark.11}" },
    },
  },
  link: {
    text: {
      description: "A link: quiet, low in chroma.",
      ...shared.slateText,
    },
    underline: {
      description: "The subtle underline of a link.",
      value: { base: "{colors.slate.light.8}", _dark: "{colors.slate.dark.8}" },
    },
  },
  accent: {
    solid: {
      description:
        "Mulberry for the one primary action in a dialog or form. Tonal in dark, so it doesn't glare.",
      value: { base: "{colors.mulberry.light.9}", _dark: "{colors.mulberry.dark.6}" },
    },
    hover: {
      description: "The primary action under the pointer.",
      value: { base: "{colors.mulberry.light.10}", _dark: "{colors.mulberry.dark.7}" },
    },
    onSolid: {
      description: "Text on the primary action.",
      value: { base: "{colors.white}", _dark: "{colors.mulberry.dark.12}" },
    },
    edge: {
      description: "The edge of the primary action, which carries its contrast in dark.",
      ...shared.mulberryEdge,
    },
  },
  interpretation: {
    text: {
      description: "Friction's voice, such as the label of its interpretation or a hypothesis.",
      value: { base: "{colors.mulberry.light.11}", _dark: "{colors.mulberry.dark.11}" },
    },
    surface: {
      description: "Sets Friction's interpretation apart from what it observed.",
      value: { base: "{colors.mulberry.light.3}", _dark: "{colors.mulberry.dark.3}" },
    },
    edge: {
      description: "The bar on the leading edge of Friction's interpretation.",
      ...shared.mulberryEdge,
    },
  },
  spark: {
    description:
      "Marks a finding, and nothing else, such as the sparks of Friction's icon. Never an action, a status or text.",
    value: { base: "{colors.spark.light}", _dark: "{colors.spark.dark}" },
  },
  // A checkbox or radio button a person has chosen. Neutral, like selection.
  choice: {
    checked: {
      description: "The fill of a checked checkbox or radio button.",
      value: { base: "{colors.gray.light.12}", _dark: "{colors.gray.dark.12}" },
    },
    onChecked: {
      description: "The check or dot on a checked checkbox or radio button.",
      value: { base: "{colors.white}", _dark: "{colors.gray.dark.1}" },
    },
  },
  // How much of a task is done. Neutral, since progress says nothing about
  // how well it's going.
  progress: {
    track: {
      description: "The whole of a progress bar, behind what's done.",
      value: { base: "{colors.gray.light.4}", _dark: "{colors.gray.dark.5}" },
    },
    fill: {
      description: "What's done of a progress bar.",
      value: { base: "{colors.gray.light.12}", _dark: "{colors.gray.dark.12}" },
    },
  },
  // An edge identifies something, such as an invalid field, with 3:1
  // contrast. A border only sets a notice apart, so needs none.
  error: {
    text: {
      description: "An error a person can fix, such as why a field is invalid.",
      ...shared.redText,
    },
    edge: {
      description: "The edge of an invalid field.",
      ...shared.redEdge,
    },
    surface: {
      description: "Behind a notice of an error.",
      value: { base: "{colors.red.light.2}", _dark: "{colors.red.dark.3}" },
    },
    border: {
      description: "The edge of a notice of an error.",
      value: { base: "{colors.red.light.6}", _dark: "{colors.red.dark.7}" },
    },
  },
  destructive: {
    text: {
      description: "An action that can't be undone among others, such as a menu's Delete.",
      ...shared.redText,
    },
    solid: {
      description:
        "The action that confirms what can't be undone, such as deleting. Tonal in dark, like the primary action.",
      value: { base: "{colors.red.light.9}", _dark: "{colors.red.dark.6}" },
    },
    hover: {
      description: "That action under the pointer.",
      value: { base: "{colors.red.light.10}", _dark: "{colors.red.dark.7}" },
    },
    onSolid: {
      description: "Text on that action.",
      value: { base: "{colors.white}", _dark: "{colors.red.dark.12}" },
    },
    edge: {
      description: "Its edge, which carries its contrast in dark.",
      ...shared.redEdge,
    },
  },
  // Always alongside an icon and words, which say the same.
  warning: {
    text: {
      description: "Something that needs attention but isn't an error, such as an interrupted run.",
      value: { base: "{colors.amber.light.11}", _dark: "{colors.amber.dark.11}" },
    },
    surface: {
      description: "Behind a notice of a warning.",
      value: { base: "{colors.amber.light.2}", _dark: "{colors.amber.dark.3}" },
    },
    border: {
      description: "The edge of a notice of a warning.",
      value: { base: "{colors.amber.light.6}", _dark: "{colors.amber.dark.7}" },
    },
  },
  success: {
    text: {
      description:
        "Something that went as a person intended, such as an investigation that started.",
      value: { base: "{colors.green.light.11}", _dark: "{colors.green.dark.11}" },
    },
    surface: {
      description: "Behind a notice of success.",
      value: { base: "{colors.green.light.2}", _dark: "{colors.green.dark.3}" },
    },
    border: {
      description: "The edge of a notice of success.",
      value: { base: "{colors.green.light.6}", _dark: "{colors.green.dark.7}" },
    },
  },
  // Not a surface: text never sits on it. Its opacity sets how much it dims.
  backdrop: {
    description: "Dims the page behind a dialog.",
    value: { base: "{colors.black}", _dark: "{colors.black}" },
  },
  focus: {
    ring: {
      description: "The keyboard focus ring, and the focus edge of a region such as a tab panel.",
      value: { base: "{colors.slate.light.9}", _dark: "{colors.slate.dark.10}" },
    },
    background: {
      description: "The tint behind a focused control, such as a tab. Distinct from hover.",
      value: { base: "{colors.slate.light.5}", _dark: "{colors.slate.dark.6}" },
    },
    text: {
      description: "The label of a focused control on its tint.",
      ...shared.slateText,
    },
  },
  selection: {
    background: {
      description: "Text a person has selected.",
      value: { base: "{colors.slate.light.5}", _dark: "{colors.slate.dark.6}" },
    },
  },
  // The mole's world, drawn in the scenes of empty views. Above the ground, a
  // scene shows the surface behind it.
  illustration: {
    soil: {
      description: "The ground, in cross-section.",
      value: { base: "{colors.illustration.light.soil}", _dark: "{colors.illustration.dark.soil}" },
    },
    speck: {
      description: "Grains in the soil.",
      value: {
        base: "{colors.illustration.light.speck}",
        _dark: "{colors.illustration.dark.speck}",
      },
    },
    tunnel: {
      description: "Inside a tunnel.",
      value: {
        base: "{colors.illustration.light.tunnel}",
        _dark: "{colors.illustration.dark.tunnel}",
      },
    },
    tunnelEdge: {
      description: "The wall of a tunnel.",
      value: {
        base: "{colors.illustration.light.tunnelEdge}",
        _dark: "{colors.illustration.dark.tunnelEdge}",
      },
    },
    line: {
      description:
        "The ground's surface and the lines of things drawn, such as a lens or a flag's pole.",
      value: { base: "{colors.illustration.light.line}", _dark: "{colors.illustration.dark.line}" },
    },
    root: {
      description: "Roots and their stumps.",
      value: { base: "{colors.illustration.light.root}", _dark: "{colors.illustration.dark.root}" },
    },
    handle: {
      description: "The lens's handle.",
      value: {
        base: "{colors.illustration.light.handle}",
        _dark: "{colors.illustration.dark.handle}",
      },
    },
    nest: {
      description: "The nest's straw.",
      value: { base: "{colors.illustration.light.nest}", _dark: "{colors.illustration.dark.nest}" },
    },
    nestEdge: {
      description: "The edges and weave of the nest's straw.",
      value: {
        base: "{colors.illustration.light.nestEdge}",
        _dark: "{colors.illustration.dark.nestEdge}",
      },
    },
    flag: {
      description: "The flag that marks the goal, in the accent.",
      value: { base: "{colors.mulberry.light.9}", _dark: "{colors.mulberry.dark.11}" },
    },
    fur: {
      description: "The mole's velvet fur.",
      value: { base: "{colors.illustration.light.fur}", _dark: "{colors.illustration.dark.fur}" },
    },
    furTexture: {
      description: "The lie of the mole's fur.",
      value: {
        base: "{colors.illustration.light.furTexture}",
        _dark: "{colors.illustration.dark.furTexture}",
      },
    },
    muzzle: {
      description: "The mole's lighter muzzle.",
      value: {
        base: "{colors.illustration.light.muzzle}",
        _dark: "{colors.illustration.dark.muzzle}",
      },
    },
    whisker: {
      description: "The mole's whiskers.",
      value: {
        base: "{colors.illustration.light.whisker}",
        _dark: "{colors.illustration.dark.whisker}",
      },
    },
    cheek: {
      description: "The mole's cheek.",
      value: {
        base: "{colors.illustration.light.cheek}",
        _dark: "{colors.illustration.dark.cheek}",
      },
    },
    eye: {
      description: "The mole's eye.",
      value: { base: "{colors.illustration.light.eye}", _dark: "{colors.illustration.dark.eye}" },
    },
    glint: {
      description: "The glint in the mole's eye.",
      value: { base: "{colors.white}", _dark: "{colors.white}" },
    },
    shine: {
      description: "Light on glass, such as a lens's.",
      value: { base: "{colors.white}", _dark: "{colors.illustration.dark.shine}" },
    },
    nose: {
      description: "The mole's nose and claws.",
      value: { base: "{colors.illustration.light.nose}", _dark: "{colors.illustration.dark.nose}" },
    },
    paw: {
      description: "The mole's paws.",
      value: { base: "{colors.illustration.light.paw}", _dark: "{colors.illustration.dark.paw}" },
    },
    shadow: {
      description: "The shadow beneath the mole.",
      value: {
        base: "{colors.illustration.light.shadow}",
        _dark: "{colors.illustration.dark.shadow}",
      },
    },
  },
  // A change for better or worse, such as how an experience differs after a
  // change. Apart from success and error, since a change isn't an outcome.
  change: {
    better: {
      description: "A change for the better.",
      value: { base: "{colors.teal.light.11}", _dark: "{colors.teal.dark.11}" },
    },
    worse: {
      description: "A change for the worse.",
      value: { base: "{colors.orange.light.11}", _dark: "{colors.orange.dark.11}" },
    },
  },
  changeSurface: {
    better: {
      description: "Behind a change for the better, such as an improvement's badge.",
      value: { base: "{colors.teal.light.2}", _dark: "{colors.teal.dark.3}" },
    },
    worse: {
      description: "Behind a change for the worse, such as a regression's badge.",
      value: { base: "{colors.orange.light.2}", _dark: "{colors.orange.dark.3}" },
    },
  },
});
