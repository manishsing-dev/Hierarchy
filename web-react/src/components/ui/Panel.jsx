export function Panel({as:Element='section',className='',children,...props}){
 return <Element className={'panel '+className} {...props}>{children}</Element>;
}
