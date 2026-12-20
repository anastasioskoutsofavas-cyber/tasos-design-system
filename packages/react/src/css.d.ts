// A CSS Module's class names, as the bundler of the site using the package compiles them.
declare module "*.module.css" {
  const classes: { readonly [name: string]: string };
  export default classes;
}
