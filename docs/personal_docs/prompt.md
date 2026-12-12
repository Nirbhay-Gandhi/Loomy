### Editor Feature
1. to include Debugger of teteditor in main app
```text
I like the concept of debug drawer, now don't keep ia at the bottom, instead i am thinking we can keep a kind of available actions button drawer at the right when clicked it should sohw all the current available actions and should slide a page from right 
and we can have proper viewframe to show html content, option to export markdown, etc (all the available options in drawer body)
```

2. add new fonts in editor , inc font size 
```text
There's one thing , I was testing the app by pasting content from one html website into the editor, where i loved its font pasting the image of hwo the text after pasting it in editor (), this is the url (https://hyperskill.org/learn/step/6491) can you please check and see that we can have option to provide multiple font/ themes to the user and to change them (provided the demand is feasible and does not require much of the work to integrate)
```


### Context related
1. 
```text
okay, now first of all create a new design document including all the information about the frontend was designed and backend is now req to designed since we have done few changes, how to start with backend exact processs like going to where to enable all backend related process/ creating databases  
```

### Overall App related
1. Future enhancements for efficiency
```text 
show components only when all of the syles are loaded.. 
```

2. To understand the app, keep the consistant context across all models
```text
i want to ask a quesiton i am a developer, mainly work on python, now a days i really like making fullstack apps with the help of ai chatbots. currently i am working on to develop a siimlar application like confluence with more added feature, and currently i am workong on front end..

now the problem i am facing is, when i start any project from scratch from ai websites like GLM (currently using), it created first version, then using the prompts i enhanced/ resolved the bugs all working fine...  now what happens is, once the context window / token limit is over i cannot make more changes.. then i have to switch to another app where you would have correctly guessed that context is lossed.  now the thing is entire code base is being written by ai, i have zero understanding on how its developed so as to provide relevant function(s)/ files to any other model and ask to make necessary changes and if i try to understand entire flow manually  it really really takes a long time to understand in that depth , so it basically like understanding each components, its functions how are these functions interacting with one another.. then i have to be completely dependent on ai only.. what ever ai makes the changes, go with it / if not appropriate prompt it to enhcnce it..
   
so, now my question is for such large code bases how to keep a proper context so that even upon switching the models , model can get the entire context of what has been developed in the app and where to make the chanes rather then asking eveytime like first go through the project (to store the context) then asking followup questions.. Yea that fact i understand that if i change the model and since now new model would not have access to my entire codebase (since i am using website chat bot) i might get a function or model may ask the relevant files (based on the context) to see and to make the changes in only those files

how other   engineers are doing it across the globle and how you suggest it to go with this?
   
```


### On going bug resolution 
1. on going session - v9
```text
few more bugs and enhancements - 
bugs - 
1. The drag icon is coming on top/ overlaying of the elements (its too right), instead keep it at the position where the "+" icon remove "+" icon which is to the left of drag icon, and just add 'add above', 'add below' in the drop down which comes upon clicking the drag icon
2. plus icon affecting the visibility of "v"  beside '+' icon in tool panel, upon clicking add-trigger beside drag icon it appears/disappreas resolve this
3. again the table element, no header row is coming by default, previously it was there. And No columns borders in the table, please add them
4. while deiting if added more columns and increased the width, the table becomes horizontally scrollable element, but upon clicking on puslish it fits in the same page shrinking the width of columns, ideally it should remain the same horiontally scrollable element. 
5. there a bug in toggle list, in edit mode clicking on close makes it spin 2 times, and in edit mode first toggle icon comes to right position then text collapes, it feels wired resolve this. but at the same time the collapsable transition animation which comes upon publish is very smooth (so keep that)
6. in edit mode in toggle element, previously if i am writing anything in toggle mode (in indent), then upon pressing enter key 2 times, curor use to go to its nomral position (on left), no its not happening 
7. in the code editor the text is not rendering the syles as per the language selected.. the style in the edit box stays in plain text only although the relevant language do show on top 
8. Animation for collapsible feels very laggy

enhancements - 
1. In the standalone texteditor app which i created and shared it with you in that there was a section called debug drawer, that concept i really like we can include that in our current application, the design will be , to add the buttons exported html, markdown, json blocks, should be 3 differnt lists in the drop down. upon clicking the exported html, json a side window from right should open displaying just the readme content fo the page and options to , copy/ export html/ json. Markdown should have the option to export mark down + import from mark down (which was there in the poc as well)

-----
A lot of changes , make sure to test it thoroughly and the existing functionality stays unimpacted.
nd secondly the problem i am facing is now as you know entire code i am generating is through a AI models, i am not writing the code so whenever limit for any particular model gets over and i have to switch to any other model i have to provide entire code base again and have to ask that model to understand the code and then make the req changes, so rather if we can maintain a deatiled context document with every iteration so that ai knows what to do just by giving the context, so now with evey delivery along with app you will also provide me the updated project documentation with contains the entire context of that chat such that just pasting the chat into any other ai model provides e the same result 
```

2. 
```text

```

### SQL Editor

1. enhanceing 1st draft
```text
enhancements - 
1. in dashboard don't show section progress section
2. no arrow in side bar toggle visible in light mode
3. in the Practice board show the questions with sections attched in the image 
4. no need to show [P] or [C] tag to user, just show a simple </> svg icon in front of every question
5. in question board in side bar by default the collapsable should be collapsed
6. which ever question is opened should be highlighted in sidebar
7. in the question content box, remove the div box immediately after question which shows the edit/ del/ back / revision due button, keep as icons beside question title. and in question display, do not show search bar/ filter drop down
8. do not display the question content in the block, keep it in the para. 
9. keep the [P], difficult level, tags after the columns (like we have in leet code)
10. no need to show sample data section
11. similar questions and mirror questions should be collapsable and scrollable
12. in simlar question section, add link button is only visible upon hover
13. in similar questions, while displaying the questions keep the serial number and show just difficulty level | solve status , no other things
14.  same for mirror questions, while displaying the questions keep the serial number and show just difficulty level | solve status , no other things
15. in the side bar while showing the questions , do not make an indentation, start from the left only
16. design wise i need to make the code editor similar to leep code 

```