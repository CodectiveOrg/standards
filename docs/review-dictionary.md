# Code review dictionary

Adapted from the
[Codective code review dictionary](https://docs.codective.ir/clean-code/code-review/dictionary).
Match the reviewer's comment to the line they marked in the diff.

| Comment         | Requested change or meaning                                                                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `x`             | Delete the marked line.                                                                                                                                                      |
| `^`             | Insert a blank line immediately above the marked line.                                                                                                                       |
| `v`             | Insert a blank line immediately below the marked line.                                                                                                                       |
| `ree`           | Remove the extra blank line.                                                                                                                                                 |
| `اشتباه تکراری` | The reviewer has flagged this before. Search the entire project for this and other previously flagged issues and fix matching occurrences, including those without comments. |
| `دیکشنری`       | The issue is covered here. Identify and apply the relevant rule now and in future changes.                                                                                   |
| `چسب`           | Remove all whitespace between an empty element's opening and closing tags, as in `<textarea></textarea>`.                                                                    |
| `unit`          | Choose a more appropriate CSS unit, usually `rem`.                                                                                                                           |
| `nest`          | Nest CSS rules to mirror the HTML structure.                                                                                                                                 |
| `short it`      | Combine the CSS declarations into a shorthand property.                                                                                                                      |
| `long it`       | Expand the CSS shorthand into separate longhand declarations.                                                                                                                |
| `غ`             | The reviewer considers this unacceptable.                                                                                                                                    |
| `U+1F610` or `:/`    | The reviewer strongly objects.                                                                                                                                               |

For `غ`, `U+1F610`, and `:/`, use the surrounding code and discussion to identify the
concern. Ask for clarification if the intended fix is still unclear.
