export function Button({variant='default',children,className='',...props}){
 return <button type="button" className={'button button--'+variant+' '+className} {...props}>{children}</button>;
}
