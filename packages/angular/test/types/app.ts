// An app's use of the parts, held to their types: only what a part needs has to be given.
import { Component } from "@angular/core";
import { Link, Message } from "@tasos/angular";

@Component({
  selector: "app-root",
  imports: [Link, Message],
  template: `
    <tds-message>Read <tds-link href="#notes">the notes</tds-link></tds-message>
    <tds-message tone="green" tag="li" className="mine">Done</tds-message>
  `,
})
export class App {}
