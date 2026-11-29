---
name: VTDesk
description: Nền tảng điều phối dịch vụ và quản trị yêu cầu liên phòng ban cấp doanh nghiệp. Giao diện sáng với các thẻ bề mặt trắng trên nền xám ấm, thanh điều hướng đen sơn mài, màu đỏ son (#B5301C), vàng thếp (#D9A441) nhấn mạnh hành động, và dải nhận diện vai trò nghiệp vụ (nhân viên, trưởng phòng, ban lãnh đạo điều hành).
colors:
  canvas: "#f3f0ec"
  surface: "#ffffff"
  ink: "#1f1715"
  ink-muted: "#6b5f5a"
  line: "#e2dbd3"
  line-strong: "#c9bdb2"
  accent-600: "#b5301c"
  accent-700: "#8f2314"
  blue-700: "#1d4ea0"
  sea-700: "#0b6b63"
  ochre-500: "#d9a441"
  brick-500: "#c21b4d"
  moss-700: "#1f6b3f"
  mine-600: "#4a50b8"
typography:
  headline:
    fontFamily: "Anton, M PLUS Rounded 1c, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 400
  body:
    fontFamily: "M PLUS Rounded 1c, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
rounded:
  chip: "6px"
  control: "6px"
  panel: "8px"
---

# Design System: VTDesk

## Overview

**Creative North Star: "The Enterprise Dispatch Board"**

A light, quiet work surface: white panels on a cool grey canvas, hairline borders, a single cinnabar (#B5301C) action colour, a blue top bar and a light left sidebar. The home page changes with the viewer's role: staff see what waits on them and their department queue; department heads add a status strip for their department, the unassigned list and overdue tickets; executives see company-wide counts, load per department and overdue tickets.

The top bar is solid blue (#1F1715, lacquer black) with the create action and account menu; navigation lives in a light left sidebar with a blue active marker. Violet stays reserved for work waiting on the viewer. Each department is an icon on a solid colour next to its name. Icons are small outline SVGs (sun and moon for the theme, one per department, a person for avatars), always paired with a text label.

## Manga layer

- Display face Anton (condensed gothic title lettering, Vietnamese subset) for page titles, panel titles, tabs, KPI numbers and the wordmark; body face M PLUS Rounded 1c, at weight 800 for buttons, badges and other small labels.
- Panels use a 2.5px ink outline with a hard gold offset shadow; page titles sit in a skewed cinnabar chapter banner.
- Screentone dots and radiating speed lines are the only decoration; urgent items carry an impact burst; comments are speech bubbles.
